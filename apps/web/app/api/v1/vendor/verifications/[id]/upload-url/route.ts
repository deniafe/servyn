import "server-only";
import { type NextRequest, NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { createIdentityRepository } from "@servyn/domain-identity";
import { generateR2PresignedUrl, getR2Config } from "@/lib/r2-presign";
import { createLogger } from "@servyn/observability";
import { requireAuth } from "@/lib/auth";
import { asVerificationId } from "@servyn/core";

const logger = createLogger({
  service: "web",
  module: "api.vendor.verifications.upload-url",
});

const ALLOWED_CONTENT_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
] as const;
type AllowedContentType = (typeof ALLOWED_CONTENT_TYPES)[number];

function resolveContentType(raw: string | null): AllowedContentType {
  if (raw && (ALLOWED_CONTENT_TYPES as readonly string[]).includes(raw)) {
    return raw as AllowedContentType;
  }
  return "application/pdf";
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const session = await requireAuth();
  const { identity } = session;

  if (!identity.vendorProfile) {
    return NextResponse.json(
      { ok: false, error: { code: "FORBIDDEN", message: "Vendor profile required" } },
      { status: 403 },
    );
  }

  const { id } = await params;
  const contentType = resolveContentType(req.nextUrl.searchParams.get("contentType"));

  const r2Config = getR2Config();
  if (!r2Config) {
    return NextResponse.json(
      { ok: false, error: { code: "EXTERNAL_SERVICE_ERROR", message: "Storage unavailable" } },
      { status: 503 },
    );
  }

  try {
    const db = getDb();
    const repo = createIdentityRepository(db);
    const verification = await repo.findVerificationById(asVerificationId(id));

    if (
      !verification ||
      (verification.vendorId as string) !== (identity.vendorProfile.id as string)
    ) {
      return NextResponse.json(
        { ok: false, error: { code: "NOT_FOUND", message: "Verification not found" } },
        { status: 404 },
      );
    }

    if (!verification.objectKey) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "CONFLICT",
            message: "No object key; create a new verification instead",
          },
        },
        { status: 409 },
      );
    }

    const uploadUrl = generateR2PresignedUrl(r2Config, {
      method: "PUT",
      objectKey: verification.objectKey,
      expiresIn: 900,
      contentType,
    });

    return NextResponse.json({ ok: true, data: { uploadUrl } });
  } catch (err) {
    logger.error("GET upload-url failed", { err: err instanceof Error ? err.message : String(err) });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Failed to generate upload URL" } },
      { status: 500 },
    );
  }
}
