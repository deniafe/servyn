import "server-only";
import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod/v4";
import { getDb, bookings, payments, bookingEvents, auditLog } from "@servyn/db";
import { eq } from "@servyn/db";
import { createBookingRepository, transition, type PolicyVersion } from "@servyn/domain-booking";
import { transitionPayment, type PaymentState } from "@servyn/domain-payments";
import { createLogger } from "@servyn/observability";
import { requireAdminApi } from "@/lib/admin-auth";
import { getStripeClient } from "@/lib/stripe";
import { asBookingId, asPolicyVersionId, newUlid } from "@servyn/core";

const logger = createLogger({ service: "web", module: "api.admin.bookings.force-cancel" });

const BodySchema = z.object({
  reason: z.string().min(1),
  refundMinor: z.number().int().min(0).optional().nullable(),
});

const FALLBACK_POLICY: PolicyVersion = {
  id: asPolicyVersionId("01J8POLICYV1SEED0000000"),
  version: "1.0.0",
  cancellationRules: {
    vendorCancelPct: 100,
    customerMoreThan48hPct: 100,
    customer24to48hPct: 50,
    customerLess24hPct: 0,
  },
  refundRules: { noShowRefundPct: 0 },
  requireReacceptance: false,
  effectiveFrom: new Date(0),
  createdAt: new Date(0),
};

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const gate = await requireAdminApi("admin.bookings.manage");
  if (!gate.ok) return gate.response;
  const { session } = gate;

  const { id } = await params;
  const parsed = BodySchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: { code: "BAD_REQUEST", message: "reason is required" } },
      { status: 400 },
    );
  }

  const { reason, refundMinor } = parsed.data;
  const actorId = session.identity.user.id;
  const db = getDb();

  try {
    const bookingRepo = createBookingRepository(db);
    const booking = await bookingRepo.findBookingById(asBookingId(id));
    if (!booking) {
      return NextResponse.json(
        { ok: false, error: { code: "NOT_FOUND", message: "Booking not found" } },
        { status: 404 },
      );
    }

    const policy =
      (await bookingRepo.findPolicyVersionById(booking.policyVersionId)) ??
      (await bookingRepo.findLatestPolicyVersion()) ??
      FALLBACK_POLICY;

    const fsmResult = transition(
      booking,
      { type: "admin_override", targetStatus: "cancelled" },
      policy,
    );
    if (!fsmResult.ok) {
      return NextResponse.json(
        { ok: false, error: { code: fsmResult.error.code, message: fsmResult.error.message } },
        { status: 409 },
      );
    }

    const [payment] = await db
      .select({
        id: payments.id,
        state: payments.state,
        amountMinor: payments.amountMinor,
        stripePaymentIntentId: payments.stripePaymentIntentId,
      })
      .from(payments)
      .where(eq(payments.bookingId, id))
      .limit(1);

    const requestedRefundMinor = refundMinor ?? payment?.amountMinor ?? 0;
    if (payment && requestedRefundMinor > payment.amountMinor) {
      return NextResponse.json(
        { ok: false, error: { code: "BAD_REQUEST", message: "Refund exceeds original amount" } },
        { status: 400 },
      );
    }

    let paymentTransitionedToPending = false;
    await db.transaction(async (tx) => {
      await tx
        .update(bookings)
        .set({ status: fsmResult.value.status, updatedAt: new Date() })
        .where(eq(bookings.id, id));

      if (
        payment &&
        requestedRefundMinor > 0 &&
        (payment.state === "held" || payment.state === "releasable")
      ) {
        const nextPaymentState = transitionPayment(payment.state as PaymentState, {
          type: "refund_initiated",
        });
        await tx
          .update(payments)
          .set({ state: nextPaymentState, updatedAt: new Date() })
          .where(eq(payments.id, payment.id));
        paymentTransitionedToPending = true;
      }

      await tx.insert(bookingEvents).values({
        id: newUlid(),
        bookingId: id,
        actorId,
        status: fsmResult.value.status,
        metadata: {
          actor: "admin",
          reason,
          adminNote: reason,
          action: "admin_force_cancel",
          refundMinor: requestedRefundMinor,
        },
        at: Date.now(),
      });

      await tx.insert(auditLog).values({
        id: newUlid(),
        actorId,
        action: "booking.force_cancel",
        resourceType: "booking",
        resourceId: id,
        metadata: { reason, refundMinor: requestedRefundMinor },
        at: Date.now(),
      });
    });

    if (payment && paymentTransitionedToPending) {
      if (process.env["STRIPE_SECRET_KEY"] && payment.stripePaymentIntentId) {
        await getStripeClient().refunds.create(
          {
            payment_intent: payment.stripePaymentIntentId,
            amount: requestedRefundMinor,
            metadata: { bookingId: id, actorId, reason: "admin_force_cancel" },
          },
          { idempotencyKey: `admin-force-cancel-booking-${id}-${payment.id}` },
        );
      }

      const settledState = transitionPayment("refund_pending", {
        type: "refund_completed",
      });
      await db
        .update(payments)
        .set({ state: settledState, updatedAt: new Date() })
        .where(eq(payments.id, payment.id));
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    logger.error("POST /api/v1/admin/bookings/[id]/force-cancel failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Failed to force-cancel booking" } },
      { status: 500 },
    );
  }
}
