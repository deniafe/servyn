import "server-only";
import { NextResponse } from "next/server";
import { getDb, feeWaivers, auditLog } from "@servyn/db";
import { eq } from "@servyn/db";
import { createLogger } from "@servyn/observability";
import { requireAdminApi } from "@/lib/admin-auth";
import { newUlid } from "@servyn/core";


const logger = createLogger({ service: "web", module: "api.admin.fee-waivers.revoke" });

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const gate = await requireAdminApi("admin.fee_waivers.manage");
  if (!gate.ok) return gate.response;
  const { session } = gate;

  const { id } = await params;
  const actorId = session.identity.user.id;
  const db = getDb();

  try {
    await db
      .update(feeWaivers)
      .set({ endsOn: new Date() })
      .where(eq(feeWaivers.id, id));

    await db.insert(auditLog).values({
      id: newUlid(),
      actorId,
      action: "fee_waiver.revoke",
      resourceType: "fee_waiver",
      resourceId: id,
      metadata: null,
      at: Date.now(),
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    logger.error("DELETE /api/v1/admin/fee-waivers/[id] failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Failed to revoke fee waiver" } },
      { status: 500 },
    );
  }
}
