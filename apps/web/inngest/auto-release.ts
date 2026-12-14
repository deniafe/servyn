import "server-only";
import { z } from "zod/v4";
import { asBookingId, asUserId } from "@servyn/core";
import { getDb } from "@servyn/db";
import { createBookingRepository } from "@servyn/domain-booking";
import { createDisputesRepository } from "@servyn/domain-disputes";
import { createIdentityRepository } from "@servyn/domain-identity";
import { createPaymentsRepository } from "@servyn/domain-payments";
import { createVendorRepository } from "@servyn/domain-catalog";
import { createLogger } from "@servyn/observability";
import { halfWindowDuration } from "@/lib/release-rules";
import { releaseHeldPayment } from "@/lib/release-service";
import {
  buildAutoReleaseWarningEmail,
  buildCompletionActionEmail,
  buildPayoutReleasedEmail,
} from "@/lib/payout-emails";
import { inngest } from "./client";

const logger = createLogger({ service: "web", module: "inngest.auto-release" });

const VendorCompletedPayloadSchema = z.object({
  bookingId: z.string().min(1),
  vendorId: z.string().min(1),
  customerId: z.string().min(1),
  autoReleaseAt: z.string().min(1),
});

function appUrl(): string {
  return process.env["NEXT_PUBLIC_APP_URL"] ?? "https://servyn.net";
}

function pence(minor: number): string {
  return `£${(minor / 100).toFixed(2)}`;
}

/**
 * Inngest function: payments.auto-release-48h (U15, spec 15.md).
 *
 * Triggered when a vendor marks a booking complete. Two sleeps split the
 * 48-hour window so the warning email fires at the halfway mark:
 *
 *   t0      → action-needed email (completion nudge) to the customer
 *   t0+24h  → auto-release warning email (re-checked against live state)
 *   t0+48h  → release: guarded `releaseHeldPayment(basis: "auto_48h")`
 *             + booking `auto_release_complete`
 *
 * `cancelOn` events (matched on `data.bookingId`):
 *   - `booking/disputed`  — a problem was reported; payout is paused
 *   - `payments/released` — the customer confirmed and the transfer is recorded
 *
 * The `SERVYN_AUTO_RELEASE_MS` env override (dev/E2E only, forced off in
 * production by `autoReleaseWindowMs`) shortens the whole window.
 */
export const bookingAutoRelease = inngest.createFunction(
  {
    id: "payments.auto-release-48h",
    cancelOn: [
      { event: "booking/disputed", match: "data.bookingId" },
      { event: "payments/released", match: "data.bookingId" },
    ],
  },
  { event: "booking/vendor-completed" },
  async ({ event, step }) => {
    const parsed = VendorCompletedPayloadSchema.safeParse(event.data);
    if (!parsed.success) {
      logger.warn("auto-release received invalid payload", { eventId: event.id });
      return { skipped: true, reason: "invalid_payload" };
    }
    const { bookingId, customerId, vendorId, autoReleaseAt } = parsed.data;

    const loadContext = async () => {
      const db = getDb();
      const bookingRepo = createBookingRepository(db);
      const vendorRepo = createVendorRepository(db);
      const identityRepo = createIdentityRepository(db);
      const paymentsRepo = createPaymentsRepository(db);
      const disputesRepo = createDisputesRepository(db);

      const booking = await bookingRepo.findBookingById(asBookingId(bookingId));
      if (!booking) return null;

      const [customerProfile, customerUser, vendorProfile, vendorService, payment, openDispute] =
        await Promise.all([
          identityRepo.findCustomerProfileByUserId(asUserId(customerId)),
          identityRepo.findUserById(asUserId(customerId)),
          vendorRepo.findVendorProfileById(vendorId),
          vendorRepo.findServiceById(booking.serviceId as string),
          paymentsRepo.findPaymentByBookingId(booking.id),
          disputesRepo.findOpenDisputeByBookingId(booking.id),
        ]);

      const vendorUser = vendorProfile
        ? await identityRepo.findUserById(vendorProfile.userId)
        : null;

      const customerName = customerProfile?.displayName?.trim().split(/\s+/)[0] || "there";
      const serviceTitle = vendorService?.title ?? "your booking";
      const vendorName = vendorProfile?.businessName ?? "the vendor";

      return {
        booking,
        payment,
        openDispute,
        customerName,
        customerEmail: customerUser?.email ?? null,
        vendorName,
        vendorEmail: vendorUser?.email ?? null,
        vendorUserId: vendorProfile?.userId ?? null,
        serviceTitle,
        amountLabel: pence(booking.grossPrice.amountMinor),
        vendorShareLabel: pence(booking.vendorShare.amountMinor),
        confirmationUrl: `${appUrl()}/bookings/${bookingId}/completion`,
      };
    };

    // t0: completion nudge (action-needed email) to the customer.
    await step.run("send-action-needed", async () => {
      const ctx = await loadContext();
      if (!ctx || ctx.booking.status !== "vendor_complete" || !ctx.customerEmail) {
        return { sent: false, reason: "not_pending" };
      }
      const emailContent = buildCompletionActionEmail({
        recipientName: ctx.customerName,
        vendorName: ctx.vendorName,
        serviceTitle: ctx.serviceTitle,
        bookingId,
        amountLabel: ctx.amountLabel,
        confirmationUrl: ctx.confirmationUrl,
      });
      await inngest.send({
        name: "notification/send",
        data: {
          userId: customerId,
          eventType: "booking_completed",
          channels: ["email", "in_app"],
          email: { to: ctx.customerEmail, ...emailContent },
          inApp: {
            title: "Action needed: confirm your booking is complete",
            body: `${ctx.vendorName} has marked "${ctx.serviceTitle}" as complete. Confirm or report a problem.`,
            url: ctx.confirmationUrl,
          },
        },
      });
      return { sent: true };
    });

    // t0 + half the window.
    await step.sleep("wait-half-window", halfWindowDuration());

    // Auto-release warning (24h before the mark in production).
    await step.run("send-warning", async () => {
      const ctx = await loadContext();
      if (
        !ctx ||
        ctx.booking.status !== "vendor_complete" ||
        ctx.payment?.state !== "held" ||
        ctx.openDispute !== null ||
        ctx.payment.autoReleaseAt?.toISOString() !== autoReleaseAt ||
        !ctx.customerEmail
      ) {
        return { sent: false, reason: "not_pending" };
      }
      const emailContent = buildAutoReleaseWarningEmail({
        recipientName: ctx.customerName,
        serviceTitle: ctx.serviceTitle,
        bookingId,
        amountLabel: ctx.amountLabel,
        confirmationUrl: ctx.confirmationUrl,
      });
      await inngest.send({
        name: "notification/send",
        data: {
          userId: customerId,
          eventType: "auto_release_warning",
          channels: ["email", "in_app"],
          email: { to: ctx.customerEmail, ...emailContent },
          inApp: {
            title: "24 hours left to confirm",
            body: `The protected payment for "${ctx.serviceTitle}" releases automatically in ~24 hours.`,
            url: ctx.confirmationUrl,
          },
        },
      });
      return { sent: true };
    });

    // The remaining half of the window.
    await step.sleep("wait-remaining-window", halfWindowDuration());

    // Release at the 48h mark.
    return step.run("release-at-48h", async () => {
      const ctx = await loadContext();
      if (!ctx) return { released: false, reason: "not_found" };

      // The customer may have confirmed between the warning and now — the
      // confirmation path already released the payment (and this function
      // was cancelled); a survived execution is idempotent.
      if (ctx.booking.status !== "vendor_complete") {
        return { released: false, reason: "customer_acted" };
      }

      const outcome = await releaseHeldPayment({ bookingId, basis: "auto_48h" });
      if (!outcome.released) {
        logger.warn("auto-release did not release", {
          bookingId,
          decision: outcome.decision,
        });
        return { released: false, reason: outcome.decision };
      }

      // Complete the booking the customer never acted on. Even if a previous
      // attempt already released the payment (`outcome.alreadyReleased`), still
      // transition `vendor_complete → completed` when the booking has not yet
      // transitioned so retries never leave a paid booking stuck.
      const bookingRepo = createBookingRepository(getDb());
      const freshBooking = await bookingRepo.findBookingById(asBookingId(bookingId));
      if (freshBooking?.status === "vendor_complete") {
        await bookingRepo.applyTransition({
          bookingId: asBookingId(bookingId),
          event: { type: "auto_release_complete" },
          actorId: asUserId((ctx.vendorUserId ?? customerId) as string),
          metadata: { releaseBasis: "auto_48h" },
        });
      }

      // Payout-released email to the vendor (best-effort via fan-out).
      if (ctx.vendorEmail && ctx.vendorUserId) {
        const emailContent = buildPayoutReleasedEmail({
          vendorName: ctx.vendorName,
          serviceTitle: ctx.serviceTitle,
          bookingId,
          vendorShareLabel: ctx.vendorShareLabel,
          releasedByCustomerConfirmation: false,
        });
        await inngest.send({
          name: "notification/send",
          data: {
            userId: ctx.vendorUserId,
            eventType: "payout_released",
            channels: ["email", "in_app"],
            email: { to: ctx.vendorEmail, ...emailContent },
            inApp: {
              title: "Payout released",
              body: `${ctx.vendorShareLabel} for "${ctx.serviceTitle}" has been released to your Stripe account.`,
              url: "/vendor/earnings",
            },
          },
        });
      }

      logger.info("auto-release completed", { bookingId, paymentId: outcome.paymentId });

      // U17: emit booking/completed so the review-invite function fires.
      try {
        const { emitBookingEvent } = await import("@/lib/booking-events");
        await emitBookingEvent("booking/completed", {
          bookingId,
          customerId,
          vendorId,
          serviceTitle: ctx.serviceTitle,
        });
      } catch (emitErr) {
        logger.warn("auto-release booking/completed emit failed", {
          bookingId,
          error: emitErr instanceof Error ? emitErr.message : String(emitErr),
        });
      }

      return { released: true, bookingId, paymentId: outcome.paymentId };
    });
  },
);
