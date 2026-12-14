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
  module: "api.vendor.verifications.view-url",
});

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const session = await requireAuth();
  const { identity } = session;

  const { id } = await params;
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

    if (!verification) {
      return NextResponse.json(
        { ok: false, error: { code: "NOT_FOUND", message: "Verification not found" } },
        { status: 404 },
      );
    }

    // Authorisation: vendor can only view their own; admin can view any
    const isOwner =
      identity.vendorProfile !== null &&
      (identity.vendorProfile.id as string) === (verification.vendorId as string);
    const isAdmin = identity.user.isAdmin;

    if (!isOwner && !isAdmin) {
      return NextResponse.json(
        { ok: false, error: { code: "FORBIDDEN", message: "Access denied" } },
        { status: 403 },
      );
    }

    if (!verification.objectKey) {
      return NextResponse.json(
        { ok: false, error: { code: "NOT_FOUND", message: "No document uploaded yet" } },
        { status: 404 },
      );
    }

    const viewUrl = generateR2PresignedUrl(r2Config, {
      method: "GET",
      objectKey: verification.objectKey,
      expiresIn: 900,
    });

    return NextResponse.json({ ok: true, data: { viewUrl } });
  } catch (err) {
    logger.error("GET view-url failed", { err: err instanceof Error ? err.message : String(err) });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Failed to generate view URL" } },
      { status: 500 },
    );
  }
}
