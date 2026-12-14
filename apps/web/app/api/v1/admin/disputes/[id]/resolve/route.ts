import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { asDisputeId, asUserId, AppError, type PaymentId } from "@servyn/core";
import { createDisputesService, createDisputesRepository } from "@servyn/domain-disputes";
import { requireAdminPermission } from "@/lib/auth";
import { appErrorResponse, enforceRateLimit } from "@/lib/api-guard";
import { AdminResolveSchema } from "@servyn/shared";
import { emitBookingEvent } from "@/lib/booking-events";
import {
  buildDisputeResolvedCustomerEmail,
  buildDisputeResolvedVendorEmail,
  sendDisputeNotificationEmail,
} from "@/lib/dispute-emails";
import { createIdentityRepository } from "@servyn/domain-identity";
import { createVendorRepository } from "@servyn/domain-catalog";
import { createBookingRepository } from "@servyn/domain-booking";
import {
  createPaymentsRepository,
  transitionPayment,
  type PaymentState,
} from "@servyn/domain-payments";
import { createTransfersService, createPaymentService } from "@/lib/payment-service";
import { getStripeClient } from "@/lib/stripe";
import { resolveReleaseMode } from "@/lib/payments-mode";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  try {
    const gate = await requireAdminPermission("admin.disputes.resolve");
    if (!gate.allowed)
      return NextResponse.json(
        { ok: false, error: { code: "FORBIDDEN", message: "Admin access required." } },
        { status: 403 },
      );

    const rateLimitRes = await enforceRateLimit("api", gate.session.identity.user.id as string);
    if (rateLimitRes) return rateLimitRes;

    const { id } = await params;
    const body = (await req.json()) as unknown;
    const parsed = AdminResolveSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "VALIDATION_ERROR",
            message: parsed.error.issues[0]?.message ?? "Invalid input.",
          },
        },
        { status: 422 },
      );
    }

    const db = getDb();
    const mode = resolveReleaseMode();

    /**
     * `executePayment` is injected into resolveDispute as the payment adapter.
     * It transitions the payment FSM and executes Stripe calls.
     * This keeps @servyn/domain-disputes free of payment/Stripe imports.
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

      if (input.outcome === "vendor_favour") {
        // disputed → released (via dispute_resolved_release)
        // The FSM requires going through under_review first if not already there,
        // or directly with dispute_resolved_release from disputed.
        const currentState = payment.state;
        const nextState = transitionPayment(currentState as PaymentState, {
          type: "dispute_resolved_release",
        });
        await payRepo.updatePaymentState(input.paymentId as PaymentId, nextState, {
          releasedAt: new Date(),
          releaseBasis: "completion_confirm",
          autoReleaseAt: null,
        });

        // Execute Stripe transfer
        if (mode === "real") {
          const bookingRepo = createBookingRepository(db);
          const payment2 = await payRepo.findPaymentById(input.paymentId as PaymentId);
          if (payment2?.bookingId) {
            const booking = await bookingRepo.findBookingById(payment2.bookingId);
            if (booking) {
              const vendorRepo = createVendorRepository(db);
              const vendor = await vendorRepo.findVendorProfileById(booking.vendorId as string);
              if (vendor?.stripeAccountId) {
                const stripe = getStripeClient();
                const paymentSvc = createPaymentService(stripe, db);
                await paymentSvc.transferToVendor(
                  input.paymentId as PaymentId,
                  vendor.stripeAccountId,
                  `dispute-vendor-${input.paymentId}`,
                  "completion_confirm",
                );
              }
            }
          }
        } else {
          // Test mode: write a synthetic Transfer row
          const transfers = createTransfersService(db);
          // Re-set state to releasable so transferToVendorTest can proceed
          await payRepo.updatePaymentState(input.paymentId as PaymentId, "releasable" as PaymentState, {
            releaseBasis: "completion_confirm",
          });
          await transfers.transferToVendorTest(input.paymentId as PaymentId, "completion_confirm");
        }
      } else if (input.outcome === "customer_favour") {
        // disputed → refunded (via dispute_resolved_refund)
        const currentState = payment.state;
        const nextState = transitionPayment(currentState as PaymentState, {
          type: "dispute_resolved_refund",
        });
        await payRepo.updatePaymentState(input.paymentId as PaymentId, nextState);

        if (mode === "real") {
          const stripe = getStripeClient();
          const paymentSvc = createPaymentService(stripe, db);
          await paymentSvc.refundPayment(
            input.paymentId as PaymentId,
            "dispute_resolved",
            input.refundMinor,
            `dispute-refund-${input.paymentId}`,
          );
        }
      } else {
        // partial — partial refund to customer + partial transfer to vendor
        // Transition to refunded on the payment record (partial amounts tracked in dispute)
        const currentState = payment.state;
        const nextState = transitionPayment(currentState as PaymentState, {
          type: "dispute_resolved_refund",
        });
        await payRepo.updatePaymentState(input.paymentId as PaymentId, nextState);

        if (mode === "real") {
          const stripe = getStripeClient();
          const paymentSvc = createPaymentService(stripe, db);
          await paymentSvc.refundPayment(
            input.paymentId as PaymentId,
            "dispute_resolved",
            input.refundMinor,
            `dispute-partial-refund-${input.paymentId}`,
          );
          if (input.transferMinor > 0) {
            const bookingRepo = createBookingRepository(db);
            const payment2 = await payRepo.findPaymentById(input.paymentId as PaymentId);
            if (payment2?.bookingId) {
              const booking = await bookingRepo.findBookingById(payment2.bookingId);
              if (booking) {
                const vendorRepo = createVendorRepository(db);
                const vendor = await vendorRepo.findVendorProfileById(
                  booking.vendorId as string,
                );
                if (vendor?.stripeAccountId) {
                  await paymentSvc.transferToVendor(
                    input.paymentId as PaymentId,
                    vendor.stripeAccountId,
                    `dispute-partial-vendor-${input.paymentId}`,
                    "completion_confirm",
                  );
                }
              }
            }
          }
        }
      }
    }

    const svc = createDisputesService(db);
    const result = await svc.resolveDispute({
      disputeId: asDisputeId(id),
      adminUserId: asUserId(gate.session.identity.user.id as string),
      outcome: parsed.data.outcome,
      refundMinor: parsed.data.refundMinor,
      reasonCode: parsed.data.reasonCode,
      adminNote: parsed.data.adminNote,
      executePayment,
    });

    // Emit dispute/resolved to cancel the SLA timer
    await emitBookingEvent("dispute/resolved", {
      disputeId: id,
      bookingId: result.dispute.bookingId as string,
      outcome: parsed.data.outcome,
    });

    // Best-effort notification emails
    try {
      const repo = createDisputesRepository(db);
      const detail = await repo.findDisputeDetailForAdmin(asDisputeId(id));
      if (detail) {
        const identityRepo = createIdentityRepository(db);
        const [customerUser, vendorUser] = await Promise.all([
          identityRepo.findUserById(detail.customerUserId),
          detail.vendorUserId ? identityRepo.findUserById(detail.vendorUserId) : null,
        ]);

        if (customerUser?.email) {
          await sendDisputeNotificationEmail({
            to: customerUser.email,
            ...buildDisputeResolvedCustomerEmail({
              recipientName: customerUser.email.split("@")[0] ?? "there",
              serviceTitle: detail.serviceTitle,
              bookingRef: detail.bookingId as string,
              outcome: parsed.data.outcome,
              refundMinor: result.refundMinor,
              transferMinor: result.transferMinor,
            }),
          });
        }
        if (vendorUser?.email) {
          await sendDisputeNotificationEmail({
            to: vendorUser.email,
            ...buildDisputeResolvedVendorEmail({
              vendorName: detail.vendorName,
              serviceTitle: detail.serviceTitle,
              bookingRef: detail.bookingId as string,
              outcome: parsed.data.outcome,
              refundMinor: result.refundMinor,
              transferMinor: result.transferMinor,
            }),
          });
        }
      }
    } catch (err) {
      // U16 review fix: log email failures at warn (code standard §4)
      const { createLogger } = await import("@servyn/observability");
      const logger = createLogger({ service: "web", module: "api.admin.disputes.resolve" });
      logger.warn("dispute resolution email notification failed", {
        disputeId: id,
        error: err instanceof Error ? err.message : String(err),
      });
    }

    return NextResponse.json({
      ok: true,
      data: {
        disputeId: result.dispute.id as string,
        state: result.dispute.state,
        outcome: parsed.data.outcome,
        refundMinor: result.refundMinor,
        transferMinor: result.transferMinor,
      },
    });
  } catch (err) {
    return appErrorResponse(err);
  }
}
