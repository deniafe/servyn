import "server-only";
import { type NextRequest, NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { createIdentityRepository } from "@servyn/domain-identity";
import { createLogger } from "@servyn/observability";
import { requireAuth } from "@/lib/auth";
import { asVerificationId } from "@servyn/core";
import { UpdateVerificationMetadataSchema } from "@servyn/shared";

const logger = createLogger({ service: "web", module: "api.vendor.verifications.patch" });

export async function PATCH(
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
  const body = await req.json().catch(() => null);
  const parsed = UpdateVerificationMetadataSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "VALIDATION_ERROR",
          message: parsed.error.issues[0]?.message ?? "Invalid input",
        },
      },
      { status: 400 },
    );
  }

  try {
    const db = getDb();
    const repo = createIdentityRepository(db);
    const existing = await repo.findVerificationById(asVerificationId(id));

    if (!existing || (existing.vendorId as string) !== (identity.vendorProfile.id as string)) {
      return NextResponse.json(
        { ok: false, error: { code: "NOT_FOUND", message: "Verification not found" } },
        { status: 404 },
      );
    }

    if (existing.state !== "unverified" && existing.state !== "pending") {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "CONFLICT",
            message: "Only pending or unverified documents may be updated",
          },
        },
        { status: 409 },
      );
    }

    const finalUpdated = await repo.updateVerificationMetadata(asVerificationId(id), {
      expiresOn: parsed.data.expiresOn ? new Date(parsed.data.expiresOn) : null,
      metadata: parsed.data.metadata ?? null,
    });

    return NextResponse.json({
      ok: true,
      data: {
        verification: {
          id: finalUpdated.id,
          vendorId: finalUpdated.vendorId,
          kind: finalUpdated.kind,
          state: finalUpdated.state,
          objectKey: finalUpdated.objectKey,
          expiresOn: finalUpdated.expiresOn?.toISOString() ?? null,
          metadata: finalUpdated.metadata !== null ? finalUpdated.metadata : undefined,
          createdAt: finalUpdated.createdAt.toISOString(),
          updatedAt: finalUpdated.updatedAt.toISOString(),
        },
      },
    });
  } catch (err) {
    logger.error("PATCH /api/v1/vendor/verifications/[id] failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Failed to update verification" } },
      { status: 500 },
    );
  }
}
