import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { asDisputeId, asUserId, asVendorId, AppError, type PaymentId } from "@servyn/core";
import { createDisputesService, createDisputesRepository } from "@servyn/domain-disputes";
import { createBookingRepository } from "@servyn/domain-booking";
import {
  createPaymentsRepository,
  transitionPayment,
  type PaymentState,
} from "@servyn/domain-payments";
import { requireRole } from "@/lib/auth";
import { appErrorResponse, enforceRateLimit } from "@/lib/api-guard";
import {
  buildDisputeResolvedCustomerEmail,
  sendDisputeNotificationEmail,
} from "@/lib/dispute-emails";
import { createIdentityRepository } from "@servyn/domain-identity";
import { createVendorRepository } from "@servyn/domain-catalog";
import { createLogger } from "@servyn/observability";

const logger = createLogger({ service: "web", module: "api.vendor.disputes.accept-refund" });

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  try {
    const gate = await requireRole("vendor", {});
    if (!gate.allowed)
      return NextResponse.json(
        { ok: false, error: { code: "FORBIDDEN", message: "Vendor role required." } },
        { status: 403 },
      );

    const rateLimitRes = await enforceRateLimit("api", gate.session.identity.user.id as string);
    if (rateLimitRes) return rateLimitRes;

    const { id } = await params;
    const vendorId = gate.session.identity.vendorProfile?.id as string;
    const vendorUserId = gate.session.identity.user.id as string;
    const db = getDb();

    // Verify ownership
    const repo = createDisputesRepository(db);
    const dispute = await repo.findDisputeById(asDisputeId(id));
    if (!dispute) throw new AppError("NOT_FOUND", "Dispute not found.", 404);

    const bookingRepo = createBookingRepository(db);
    const booking = await bookingRepo.findBookingById(dispute.bookingId);
    if (!booking || booking.vendorId !== asVendorId(vendorId)) {
      throw new AppError("FORBIDDEN", "Not authorised.", 403);
    }

    /**
     * Vendor accepts full refund = customer_favour path.
     * Transition: disputed → refunded (via dispute_resolved_refund).
     * No Stripe refund call — the payment gateway call is deferred to admin
     * or handled by webhook. Here we just move the FSM state.
     */
    async function executePayment(input: {
      outcome: "vendor_favour" | "customer_favour" | "partial";
      paymentId: string;
      amountMinor: number;
      vendorShareMinor: number;
      refundMinor: number;
      transferMinor: number;
    }): Promise<void> {
      const payRepo = createPaymentsRepository(db);
      const payment = await payRepo.findPaymentById(input.paymentId as PaymentId);
      if (!payment) throw new AppError("NOT_FOUND", "Payment not found.", 404);

      const nextState = transitionPayment(payment.state as PaymentState, {
        type: "dispute_resolved_refund",
      });
      await payRepo.updatePaymentState(input.paymentId as PaymentId, nextState);
    }

    const svc = createDisputesService(db);
    const result = await svc.resolveDispute({
      disputeId: asDisputeId(id),
      // U16 review fix: use a dedicated action type for vendor-initiated resolution
      // so the audit log correctly identifies vendor_accepted as the actor context.
      // We pass the vendor's user ID here — the audit row is written by resolveDispute
      // with action "dispute.resolved"; the reasonCode "vendor_accepted" is the signal
      // that this was a self-service resolution, not an admin decision.
      adminUserId: asUserId(vendorUserId),
      outcome: "customer_favour",
      reasonCode: "vendor_accepted",
      adminNote: `Vendor voluntarily accepted full refund to customer (vendor user: ${vendorUserId}).`,
      executePayment,
    });

    // Best-effort notification to customer
    try {
      const identityRepo = createIdentityRepository(db);
      const customerUser = await identityRepo.findUserById(
        asUserId(booking.customerId as string),
      );
      const vendorRepo = createVendorRepository(db);
      const service = await vendorRepo.findServiceById(booking.serviceId as string);

      if (customerUser?.email) {
        await sendDisputeNotificationEmail({
          to: customerUser.email,
          ...buildDisputeResolvedCustomerEmail({
            recipientName: customerUser.email.split("@")[0] ?? "there",
            serviceTitle: service?.title ?? "your booking",
            bookingRef: booking.id as string,
            outcome: "customer_favour",
            refundMinor: result.refundMinor,
            transferMinor: 0,
          }),
        });
      }
    } catch (err) {
      // U16 review fix: log email failures at warn (code standard §4)
      logger.warn("vendor accept-refund notification email failed", {
        disputeId: id,
        error: err instanceof Error ? err.message : String(err),
      });
    }

    return NextResponse.json({
      ok: true,
      data: {
        disputeId: result.dispute.id as string,
        state: result.dispute.state,
        refundMinor: result.refundMinor,
      },
    });
  } catch (err) {
    return appErrorResponse(err);
  }
}
