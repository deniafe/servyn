import { NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { asUserId } from "@servyn/core";
import { createDisputesRepository } from "@servyn/domain-disputes";
import { requireAuth } from "@/lib/auth";
import { appErrorResponse } from "@/lib/api-guard";

export async function GET(): Promise<NextResponse> {
  try {
    const session = await requireAuth();
    const userId = session.identity.user.id as string;
    const db = getDb();
    const repo = createDisputesRepository(db);
    const rows = await repo.findDisputesByCustomerId(asUserId(userId));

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
      adminNote: d.adminNote,
      refundMinor: d.refundMinor,
      transferMinor: d.transferMinor,
    }));

    return NextResponse.json({ ok: true, data });
  } catch (err) {
    return appErrorResponse(err);
  }
}
