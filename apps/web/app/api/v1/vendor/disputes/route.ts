import { NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { asVendorId } from "@servyn/core";
import { createDisputesRepository } from "@servyn/domain-disputes";
import { requireRole } from "@/lib/auth";
import { appErrorResponse } from "@/lib/api-guard";

export async function GET(): Promise<NextResponse> {
  try {
    const gate = await requireRole("vendor", { requireMfa: true });
    if (!gate.allowed) return NextResponse.json({ ok: false, error: { code: "FORBIDDEN", message: "Vendor role required." } }, { status: 403 });

    const vendorId = gate.session.identity.vendorProfile?.id as string;
    const db = getDb();
    const repo = createDisputesRepository(db);
    const rows = await repo.findDisputesByVendorId(asVendorId(vendorId));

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
      reasonCode: d.reasonCode,
      refundMinor: d.refundMinor,
      transferMinor: d.transferMinor,
    }));

    return NextResponse.json({ ok: true, data });
  } catch (err) {
    return appErrorResponse(err);
  }
}
