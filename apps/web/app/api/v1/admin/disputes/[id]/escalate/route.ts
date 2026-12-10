import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { asDisputeId } from "@servyn/core";
import { createDisputesService } from "@servyn/domain-disputes";
import { requireRole } from "@/lib/auth";
import { appErrorResponse } from "@/lib/api-guard";

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  try {
    const gate = await requireRole("admin", { requireMfa: true });
    if (!gate.allowed) return NextResponse.json({ ok: false, error: { code: "FORBIDDEN", message: "Admin access required." } }, { status: 403 });

    const { id } = await params;
    const db = getDb();
    const svc = createDisputesService(db);
    const dispute = await svc.escalateDispute(asDisputeId(id));

    return NextResponse.json({
      ok: true,
      data: { id: dispute.id as string, state: dispute.state },
    });
  } catch (err) {
    return appErrorResponse(err);
  }
}
