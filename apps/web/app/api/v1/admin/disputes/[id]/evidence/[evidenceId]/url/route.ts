import { NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { asDisputeId, asUserId, AppError } from "@servyn/core";
import { createDisputesRepository } from "@servyn/domain-disputes";
import { requireAdminPermission } from "@/lib/auth";
import { appErrorResponse } from "@/lib/api-guard";
import { generateR2PresignedUrl, getR2Config } from "@/lib/r2-presign";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string; evidenceId: string }> },
): Promise<NextResponse> {
  try {
    const gate = await requireAdminPermission("admin.disputes.resolve");
    if (!gate.allowed) {
      return NextResponse.json(
        { ok: false, error: { code: "FORBIDDEN", message: "Admin access required." } },
        { status: 403 },
      );
    }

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

    // Write audit log before issuing the URL
    await repo.insertAuditLog({
      actorId: asUserId(gate.session.identity.user.id as string),
      action: "admin.viewed_evidence",
      resourceType: "evidence",
      resourceId: evidenceId,
      metadata: { disputeId: id, objectKey: ev.objectKey },
    });

    // R2 config — 501 when unconfigured
    const r2Config = getR2Config();
    if (!r2Config) {
      return NextResponse.json(
        {
          ok: false,
          error: { code: "NOT_IMPLEMENTED", message: "File storage not configured." },
        },
        { status: 501 },
      );
    }

    const viewUrl = generateR2PresignedUrl(r2Config, {
      method: "GET",
      objectKey: ev.objectKey,
      expiresIn: 300, // 5-minute TTL per spec Decision 2
    });

    return NextResponse.json({ ok: true, data: { url: viewUrl, expiresIn: 300 } });
  } catch (err) {
    return appErrorResponse(err);
  }
}
