import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { createDisputesRepository } from "@servyn/domain-disputes";
import { requireAdminPermission } from "@/lib/auth";
import { appErrorResponse } from "@/lib/api-guard";
import type { DisputeState } from "@servyn/shared";

export async function GET(req: NextRequest): Promise<NextResponse> {
  try {
    const gate = await requireAdminPermission("admin.disputes.resolve");
    if (!gate.allowed) return NextResponse.json({ ok: false, error: { code: "FORBIDDEN", message: "Admin access required." } }, { status: 403 });

    const url = new URL(req.url);
    const stateParam = url.searchParams.get("state") ?? "all";
    const db = getDb();
    const repo = createDisputesRepository(db);
    const rows = await repo.findDisputesForAdmin({ state: stateParam as DisputeState | "all" });

    const data = rows.map((d) => ({
      id: d.id as string,
      bookingId: d.bookingId as string,
      reason: d.reason,
      description: d.description,
      state: d.state,
      openedAt: d.openedAt.toISOString(),
      resolvedAt: d.resolvedAt?.toISOString() ?? null,
      serviceTitle: d.serviceTitle,
      vendorName: d.vendorName,
      customerName: d.customerName,
      amountMinor: d.amountMinor,
      paymentState: d.paymentState,
      ageHours: Math.floor((Date.now() - d.openedAt.getTime()) / 3_600_000),
    }));

    return NextResponse.json({ ok: true, data });
  } catch (err) {
    return appErrorResponse(err);
  }
}
