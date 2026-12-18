import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod/v4";
import { asBookingId, asUserId, asVendorId } from "@servyn/core";
import { getDb } from "@servyn/db";
import { createBookingRepository } from "@servyn/domain-booking";
import { createVendorRepository } from "@servyn/domain-catalog";
import { computeFee, createPaymentsRepository } from "@servyn/domain-payments";
import { createLogger, getFeatureFlag } from "@servyn/observability";
import { requireAuth } from "@/lib/auth";
import { enforceRateLimit, appErrorResponse } from "@/lib/api-guard";
import { captureTestPayment, isTestPaymentsEnabled } from "@/lib/booking-service";
import { getFeeConfig } from "@/lib/fee-config";
import { getStripeClient } from "@/lib/stripe";
import { createPaymentService } from "@/lib/payment-service";
import {
  claimIdempotencyKey,
  releaseIdempotencyKey,
  storeIdempotencyResult,
} from "@/lib/idempotency";

const logger = createLogger({ service: "web", module: "api.bookings.pay" });

const PayBodySchema = z
  .object({
    paymentMethodId: z.string().min(1).optional(),
  })
  .optional();

/**
 * Payment capture route (spec 14.md):
 * - When `payments.protected_release` is enabled: creates a real Stripe
 *   PaymentIntent via `createPaymentService()` and returns `{ clientSecret }`.
 * - Otherwise, when `SERVYN_TEST_PAYMENTS=true` (non-prod): runs the U13
 *   `captureTestPayment()` bridge.
 * - Otherwise: returns 409 `payments_disabled`.
 */
export async function POST(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const session = await requireAuth();
  if (session.impersonatedBy) {
    return NextResponse.json(
      { ok: false, error: { code: "IMPERSONATION_READ_ONLY", message: "Actions are disabled while impersonating a user." } },
      { status: 403 },
    );
  }
  const rateLimited = await enforceRateLimit("api", session.identity.user.id as string);
  if (rateLimited) return rateLimited;

  const protectedReleaseEnabled = await getFeatureFlag(
    "payments.protected_release",
    session.identity.user.id as string,
  );
  const testPaymentsEnabled = isTestPaymentsEnabled();

  if (!protectedReleaseEnabled && !testPaymentsEnabled) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "CONFLICT",
          message: "Card payments are not enabled yet.",
          details: { code: "payments_disabled" },
        },
      },
      { status: 409 },
    );
  }

  const { id } = await ctx.params;

  let rawBody: unknown = undefined;
  try {
    const text = await req.text();
    if (text.trim().length > 0) {
      rawBody = JSON.parse(text);
    }
  } catch {
    return NextResponse.json(
      { ok: false, error: { code: "VALIDATION_ERROR", message: "Invalid JSON." } },
      { status: 400 },
    );
  }

  const parsedBody = PayBodySchema.safeParse(rawBody);
  if (!parsedBody.success) {
    return NextResponse.json(
      { ok: false, error: { code: "VALIDATION_ERROR", message: "Invalid payment payload." } },
      { status: 422 },
    );
  }

  const idempotencyKey = req.headers.get("Idempotency-Key");
  if (!idempotencyKey || idempotencyKey.length < 8) {
    return NextResponse.json(
      { ok: false, error: { code: "VALIDATION_ERROR", message: "Idempotency-Key header required." } },
      { status: 400 },
    );
  }
  const claim = await claimIdempotencyKey("bookings.pay", idempotencyKey);
  if (!claim.claimed) {
    if (claim.existing === "pending") {
      return NextResponse.json(
        { ok: false, error: { code: "CONFLICT", message: "Payment is already in progress." } },
        { status: 409 },
      );
    }
    if (claim.existing) {
      let clientSecret: string | undefined;
      if (protectedReleaseEnabled && process.env["STRIPE_SECRET_KEY"]) {
        try {
          const existingPayment = await createPaymentsRepository(getDb()).findPaymentByBookingId(
            asBookingId(id),
          );
          if (existingPayment?.stripePaymentIntentId) {
            const pi = await getStripeClient().paymentIntents.retrieve(
              existingPayment.stripePaymentIntentId,
            );
            if (pi.client_secret) {
              clientSecret = pi.client_secret;
            }
          }
        } catch {
          // Non-fatal fallback
        }
      }
      return NextResponse.json({
        ok: true,
        data: {
          bookingId: claim.existing,
          replayed: true,
          ...(clientSecret ? { clientSecret } : {}),
        },
      });
    }
  }

  try {
    if (!protectedReleaseEnabled) {
      const booking = await captureTestPayment(id, session.identity.user.id as string);
      await storeIdempotencyResult("bookings.pay", idempotencyKey, booking.id);
      logger.info("test payment captured", { bookingId: booking.id, status: booking.status });
      return NextResponse.json({
        ok: true,
        data: { bookingId: booking.id, status: booking.status, testMode: true },
      });
    }

    // Real Stripe Payment Intent path (gated by payments.protected_release)
    const db = getDb();
    const booking = await createBookingRepository(db).findBookingById(asBookingId(id));
    if (!booking) {
      await releaseIdempotencyKey("bookings.pay", idempotencyKey);
      return NextResponse.json(
        { ok: false, error: { code: "NOT_FOUND", message: "Booking not found." } },
        { status: 404 },
      );
    }
    if (booking.customerId !== asUserId(session.identity.user.id as string)) {
      await releaseIdempotencyKey("bookings.pay", idempotencyKey);
      return NextResponse.json(
        { ok: false, error: { code: "FORBIDDEN", message: "This is not your booking." } },
        { status: 403 },
      );
    }
    if (booking.status !== "accepted" && booking.status !== "confirmed") {
      await releaseIdempotencyKey("bookings.pay", idempotencyKey);
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "INVALID_STATE_TRANSITION",
            message: `Cannot pay a booking in status ${booking.status}.`,
          },
        },
        { status: 409 },
      );
    }

    const vendor = await createVendorRepository(db).findVendorProfileById(
      booking.vendorId as string,
    );

    const feeConfig = getFeeConfig();
    const waiver = await createPaymentsRepository(db).findActiveFeeWaiverForVendor(
      asVendorId(booking.vendorId as string),
      new Date(),
    );
    const fee = computeFee(booking.grossPrice, feeConfig, waiver);

    const paymentService = createPaymentService(getStripeClient(), db);
    const intent = await paymentService.createPaymentIntent({
      bookingId: booking.id as string,
      vendorId: booking.vendorId as string,
      vendorStripeAccountId: vendor?.stripeAccountId ?? null,
      customerTotalMinor: fee.customerTotal.amountMinor,
      platformFeeMinor: fee.platformFee.amountMinor,
      vendorShareMinor: fee.vendorShare.amountMinor,
      idempotencyKey,
    });

    await storeIdempotencyResult("bookings.pay", idempotencyKey, booking.id);
    logger.info("stripe payment intent created", {
      bookingId: booking.id,
      paymentId: intent.paymentId,
    });
    return NextResponse.json({
      ok: true,
      data: {
        bookingId: booking.id,
        clientSecret: intent.clientSecret,
        paymentIntentId: intent.paymentIntentId,
        paymentId: intent.paymentId,
      },
    });
  } catch (err) {
    if (claim.claimed) {
      await releaseIdempotencyKey("bookings.pay", idempotencyKey);
    }
    logger.warn("payment failed", {
      bookingId: id,
      error: err instanceof Error ? err.message : String(err),
    });
    return appErrorResponse(err);
  }
}
