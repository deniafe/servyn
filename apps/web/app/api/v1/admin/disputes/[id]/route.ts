import { NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { asDisputeId, AppError } from "@servyn/core";
import { createDisputesRepository } from "@servyn/domain-disputes";
import { requireAdminPermission } from "@/lib/auth";
import { appErrorResponse } from "@/lib/api-guard";
import { createBookingRepository } from "@servyn/domain-booking";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  try {
    const gate = await requireAdminPermission("admin.disputes.resolve");
    if (!gate.allowed) return NextResponse.json({ ok: false, error: { code: "FORBIDDEN", message: "Admin access required." } }, { status: 403 });

    const { id } = await params;
    const db = getDb();
    const repo = createDisputesRepository(db);
    const detail = await repo.findDisputeDetailForAdmin(asDisputeId(id));
    if (!detail) throw new AppError("NOT_FOUND", "Dispute not found.", 404);

    // Also load booking events for the timeline
    const bookingRepo = createBookingRepository(db);
    const events = await bookingRepo.findBookingEventsByBookingId(detail.bookingId);

    return NextResponse.json({
      ok: true,
      data: {
        id: detail.id as string,
        bookingId: detail.bookingId as string,
        reason: detail.reason,
        description: detail.description,
        state: detail.state,
        openedAt: detail.openedAt.toISOString(),
        resolvedAt: detail.resolvedAt?.toISOString() ?? null,
        reasonCode: detail.reasonCode,
        adminNote: detail.adminNote,
        refundMinor: detail.refundMinor,
        transferMinor: detail.transferMinor,
        serviceTitle: detail.serviceTitle,
        vendorName: detail.vendorName,
        customerName: detail.customerName,
        amountMinor: detail.amountMinor,
        scheduledAt: detail.scheduledAt.toISOString(),
        payment: detail.payment,
        vendorStripeAccountId: detail.vendorStripeAccountId,
        customerUserId: detail.customerUserId as string,
        vendorUserId: detail.vendorUserId as string | null,
        evidence: detail.evidenceList.map((e) => ({
          id: e.id as string,
          kind: e.kind,
          body: e.body,
          objectKey: e.objectKey,
          submittedBy: e.submittedBy as string,
          createdAt: e.createdAt.toISOString(),
        })),
        bookingEvents: events.map((e) => ({
          id: e.id as string,
          status: e.status,
          actorId: e.actorId as string,
          at: e.at,
          reason: e.metadata?.reason ?? null,
        })),
      },
    });
  } catch (err) {
    return appErrorResponse(err);
  }
}
