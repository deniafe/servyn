import { NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { asDisputeId, asUserId, AppError } from "@servyn/core";
import { createDisputesRepository } from "@servyn/domain-disputes";
import { requireRole } from "@/lib/auth";
import { appErrorResponse } from "@/lib/api-guard";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string; evidenceId: string }> },
): Promise<NextResponse> {
  try {
    const gate = await requireRole("admin", { requireMfa: true });
    if (!gate.allowed) return NextResponse.json({ ok: false, error: { code: "FORBIDDEN", message: "Admin access required." } }, { status: 403 });

    const { id, evidenceId } = await params;
    const db = getDb();
    const repo = createDisputesRepository(db);

    // Verify dispute exists
    const dispute = await repo.findDisputeById(asDisputeId(id));
    if (!dispute) throw new AppError("NOT_FOUND", "Dispute not found.", 404);

    // Verify evidence belongs to this dispute
    const evidenceList = await repo.findEvidenceByDisputeId(dispute.id);
    const ev = evidenceList.find((e) => (e.id as string) === evidenceId);
    if (!ev) throw new AppError("NOT_FOUND", "Evidence not found.", 404);
    if (!ev.objectKey) throw new AppError("CONFLICT", "This evidence item has no file.", 409);

    // Audit log this access
    await repo.insertAuditLog({
      actorId: asUserId(gate.session.identity.user.id as string),
      action: "admin.viewed_evidence",
      resourceType: "evidence",
      resourceId: evidenceId,
      metadata: { disputeId: id, objectKey: ev.objectKey },
    });

    // R2 presigned URL
    const accountId = process.env.CLOUDFLARE_R2_ACCOUNT_ID;
    const bucket = process.env.CLOUDFLARE_R2_PRIVATE_BUCKET;
    if (!accountId || !bucket) {
      return NextResponse.json(
        { ok: false, error: { code: "NOT_IMPLEMENTED", message: "File storage not configured." } },
        { status: 501 },
      );
    }

    const endpoint = `https://${accountId}.r2.cloudflarestorage.com`;
    const url = `${endpoint}/${bucket}/${ev.objectKey}?X-Amz-Expires=300`;

    return NextResponse.json({ ok: true, data: { url, expiresIn: 300 } });
  } catch (err) {
    return appErrorResponse(err);
  }
}
