import "server-only";
import { NextResponse } from "next/server";
import { getDb, auditLog } from "@servyn/db";
import { createIdentityRepository } from "@servyn/domain-identity";
import { createLogger } from "@servyn/observability";
import { requireAdminApi } from "@/lib/admin-auth";
import { generateR2PresignedUrl, getR2Config } from "@/lib/r2-presign";
import { newUlid } from "@servyn/core";

const logger = createLogger({ service: "web", module: "api.admin.verifications.document-url" });

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const gate = await requireAdminApi("admin.verifications.review");
  if (!gate.ok) return gate.response;
  const { session } = gate;

  const { id } = await params;
  const db = getDb();

  try {
    const identityRepo = createIdentityRepository(db);
    const verification = await identityRepo.findVerificationById(
      id as Parameters<typeof identityRepo.findVerificationById>[0],
    );
    if (!verification) {
      return NextResponse.json(
        { ok: false, error: { code: "NOT_FOUND", message: "Verification not found" } },
        { status: 404 },
      );
    }

    const objectKey = verification.objectKey;
    if (!objectKey) {
      return NextResponse.json(
        { ok: false, error: { code: "NOT_FOUND", message: "No document attached" } },
        { status: 404 },
      );
    }

    const r2Config = getR2Config();
    if (!r2Config) {
      return NextResponse.json(
        { ok: false, error: { code: "NOT_IMPLEMENTED", message: "Document viewer not configured" } },
        { status: 501 },
      );
    }

    const url = generateR2PresignedUrl(r2Config, {
      method: "GET",
      objectKey,
      expiresIn: 300,
    });

    await db.insert(auditLog).values({
      id: newUlid(),
      actorId: session.identity.user.id,
      action: "verification.document_viewed",
      resourceType: "verification",
      resourceId: id,
      metadata: { objectKey },
      at: Date.now(),
    });

    return NextResponse.json({ ok: true, data: { url, objectKey } });
  } catch (err) {
    logger.error("GET /api/v1/admin/verifications/[id]/document-url failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Failed to generate document URL" } },
      { status: 500 },
    );
  }
}
