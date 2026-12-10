import "server-only";
import { AppError, asBookingId } from "@servyn/core";
import { getDb } from "@servyn/db";
import { createBookingRepository } from "@servyn/domain-booking";
import { createVendorRepository } from "@servyn/domain-catalog";
import { createDisputesRepository } from "@servyn/domain-disputes";
import { createPaymentsRepository, transitionPayment } from "@servyn/domain-payments";
import { createLogger } from "@servyn/observability";
import { emitBookingEvent } from "@/lib/booking-events";
import { createPaymentService, createTransfersService } from "@/lib/payment-service";
import { resolveReleaseMode } from "@/lib/payments-mode";
import { evaluateRelease, type ReleaseDecision } from "@/lib/release-rules";
import { getStripeClient } from "@/lib/stripe";
const logger = createLogger({ service: "web", module: "release-service" });

// Re-export for callers that want the pure rules.
export { evaluateRelease };

export type ServiceReleaseBasis = "completion_confirm" | "auto_48h";

export interface ReleaseOutcome {
  released: boolean;
  alreadyReleased: boolean;
  decision: ReleaseDecision["outcome"];
  paymentId: string | null;
}

/**
 * U15 single release orchestrator (spec 15.md §release-service):
 *
 * 1. Guards via `evaluateRelease` (pure rules against live state).
 * 2. `held → releasable` (sets `releasableAt`, `releaseBasis`).
 * 3. Transfer — real Stripe when `payments.protected_release` is enabled
 *    (fails closed when the vendor has no Connect account), test-mode
 *    transfer row otherwise.
 * 4. Emit `payments/released` ONLY after the transfer is recorded, so the
 *    delayed Inngest function stays scheduled as the retry path on failure.
 *
 * Idempotent: a payment already `released` is a no-op success.
 */
export async function releaseHeldPayment(input: {
  bookingId: string;
  basis: ServiceReleaseBasis;
}): Promise<ReleaseOutcome> {
  const db = getDb();
  const bookingRepo = createBookingRepository(db);
  const paymentsRepo = createPaymentsRepository(db);
  const disputesRepo = createDisputesRepository(db);
  const vendorRepo = createVendorRepository(db);

  const booking = await bookingRepo.findBookingById(asBookingId(input.bookingId));
  if (!booking) throw new AppError("NOT_FOUND", "Booking not found.", 404);

  const payment = await paymentsRepo.findPaymentByBookingId(booking.id);
  const openDispute = payment
    ? await disputesRepo.findOpenDisputeByBookingId(booking.id)
    : null;

  const decision = evaluateRelease({
    paymentState: payment?.state ?? null,
    hasOpenDispute: openDispute !== null,
    bookingStatus: booking.status,
    basis: input.basis,
  });

  if (decision.outcome === "no_payment") {
    return { released: false, alreadyReleased: false, decision: "no_payment", paymentId: null };
  }
  if (decision.outcome === "already_released") {
    return {
      released: true,
      alreadyReleased: true,
      decision: "already_released",
      paymentId: payment?.id as string,
    };
  }
  if (decision.outcome === "blocked_disputed") {
    return {
      released: false,
      alreadyReleased: false,
      decision: "blocked_disputed",
      paymentId: payment?.id as string,
    };
  }
  if (decision.outcome === "blocked_wrong_state") {
    return {
      released: false,
      alreadyReleased: false,
      decision: "blocked_wrong_state",
      paymentId: payment?.id as string,
    };
  }
  if (decision.outcome === "not_held") {
    return {
      released: false,
      alreadyReleased: false,
      decision: "not_held",
      paymentId: payment?.id as string,
    };
  }

  const mode = resolveReleaseMode();
  if (mode === "unavailable") {
    // Launch-gate posture (payments.protected_release off, test mode off):
    // the payment stays `held`; the reconciliation sweep (U30) is the backstop.
    logger.warn("release requested but no payment mode is available", {
      bookingId: input.bookingId,
      basis: input.basis,
    });
    return {
      released: false,
      alreadyReleased: false,
      decision: "unavailable",
      paymentId: payment?.id as string,
    };
  }

  // Resolve the transfer target BEFORE moving the payment to `releasable`
  // so a missing Connect account fails closed with the payment still `held`.
  let vendorStripeAccountId: string | null = null;
  if (mode === "real") {
    const vendor = await vendorRepo.findVendorProfileById(booking.vendorId as string);
    if (!vendor?.stripeAccountId) {
      throw new AppError(
        "CONFLICT",
        "This vendor has not completed payment setup; the payout is paused.",
        409,
        { code: "vendor_connect_missing" },
      );
    }
    vendorStripeAccountId = vendor.stripeAccountId;
  }

  // 2. held → releasable (idempotent when already releasable).
  if (payment!.state === "held") {
    const nextState = transitionPayment(payment!.state, { type: "release_requested" });
    await paymentsRepo.updatePaymentState(payment!.id, nextState, {
      releasableAt: new Date(),
      releaseBasis: input.basis,
    });
  }

  // 3. Transfer.
  if (mode === "real") {
    const paymentService = createPaymentService(getStripeClient(), db);
    await paymentService.transferToVendor(
      payment!.id as string,
      vendorStripeAccountId!,
      `release-${input.bookingId}`,
      input.basis,
    );
  } else {
    const transfers = createTransfersService(db);
    await transfers.transferToVendorTest(payment!.id as string, input.basis);
  }

  // 4. Emit payments/released (cancels the 48h delayed function).
  await emitBookingEvent("payments/released", {
    bookingId: input.bookingId,
    paymentId: payment!.id as string,
  });

  logger.info("protected payment released", {
    bookingId: input.bookingId,
    paymentId: payment!.id as string,
    basis: input.basis,
    mode,
  });

  return {
    released: true,
    alreadyReleased: false,
    decision: "eligible",
    paymentId: payment!.id as string,
  };
}
