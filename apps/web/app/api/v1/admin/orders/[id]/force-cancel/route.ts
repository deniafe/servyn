import "server-only";
import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod/v4";
import { getDb, orders, payments, auditLog } from "@servyn/db";
import { eq } from "@servyn/db";
import { transitionPayment, type PaymentState } from "@servyn/domain-payments";
import { createLogger } from "@servyn/observability";
import { requireAdminApi } from "@/lib/admin-auth";
import { getStripeClient } from "@/lib/stripe";
import { inngest } from "@/inngest/client";
import { newUlid } from "@servyn/core";

const logger = createLogger({ service: "web", module: "api.admin.orders.force-cancel" });

const BodySchema = z.object({
  reason: z.string().min(1),
  refundMinor: z.number().int().min(0).optional().nullable(),
});

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const gate = await requireAdminApi("admin.orders.manage");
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
    const [order] = await db
      .select({ id: orders.id, status: orders.status })
      .from(orders)
      .where(eq(orders.id, id))
      .limit(1);

    if (!order) {
      return NextResponse.json(
        { ok: false, error: { code: "NOT_FOUND", message: "Order not found" } },
        { status: 404 },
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
      .where(eq(payments.orderId, id))
      .limit(1);

    const requestedRefundMinor = refundMinor ?? payment?.amountMinor ?? 0;
    if (payment && requestedRefundMinor > payment.amountMinor) {
      return NextResponse.json(
        { ok: false, error: { code: "BAD_REQUEST", message: "Refund exceeds original amount" } },
        { status: 400 },
      );
    }

    let stripePiSucceeded = false;
    if (
      payment &&
      (payment.state === "processing" || payment.state === "requires_payment") &&
      process.env["STRIPE_SECRET_KEY"] &&
      payment.stripePaymentIntentId
    ) {
      const stripe = getStripeClient();
      const pi = await stripe.paymentIntents.retrieve(payment.stripePaymentIntentId);
      if (pi.status === "succeeded") {
        stripePiSucceeded = true;
      } else if (
        pi.status === "requires_payment_method" ||
        pi.status === "requires_confirmation" ||
        pi.status === "requires_action" ||
        pi.status === "processing" ||
        pi.status === "requires_capture"
      ) {
        try {
          await stripe.paymentIntents.cancel(pi.id);
        } catch (cancelErr) {
          const msg = cancelErr instanceof Error ? cancelErr.message : String(cancelErr);
          if (!msg.toLowerCase().includes("unexpected_state")) {
            throw cancelErr;
          }
        }
      }
    }

    let pendingPaymentState: PaymentState | null = null;
    await db.transaction(async (tx) => {
      await tx
        .update(orders)
        .set({ status: "cancelled", updatedAt: new Date() })
        .where(eq(orders.id, id));

      if (payment) {
        if (
          requestedRefundMinor > 0 &&
          (payment.state === "held" || payment.state === "releasable")
        ) {
          pendingPaymentState = transitionPayment(payment.state as PaymentState, {
            type: "refund_initiated",
          });
          await tx
            .update(payments)
            .set({ state: pendingPaymentState, updatedAt: new Date() })
            .where(eq(payments.id, payment.id));
        } else if (
          payment.state === "processing" &&
          stripePiSucceeded &&
          requestedRefundMinor > 0
        ) {
          const heldState = transitionPayment(payment.state, { type: "payment_captured" });
          pendingPaymentState = transitionPayment(heldState, { type: "refund_initiated" });
          await tx
            .update(payments)
            .set({ state: pendingPaymentState, heldAt: new Date(), updatedAt: new Date() })
            .where(eq(payments.id, payment.id));
        } else if (payment.state === "processing" || payment.state === "requires_payment") {
          const failedState = transitionPayment(payment.state, { type: "payment_failed" });
          await tx
            .update(payments)
            .set({ state: failedState, updatedAt: new Date() })
            .where(eq(payments.id, payment.id));
        }
      }

      await tx.insert(auditLog).values({
        id: newUlid(),
        actorId,
        action: "order.force_cancel",
        resourceType: "order",
        resourceId: id,
        metadata: { reason, refundMinor: requestedRefundMinor },
        at: Date.now(),
      });
    });

    if (payment && pendingPaymentState) {
      try {
        await inngest.send({
          name: "orders/auto-release-cancel",
          data: { paymentId: payment.id },
        });
      } catch {
        // Non-fatal if Inngest dev server is not running
      }

      if (process.env["STRIPE_SECRET_KEY"] && payment.stripePaymentIntentId) {
        try {
          await getStripeClient().refunds.create(
            {
              payment_intent: payment.stripePaymentIntentId,
              amount: requestedRefundMinor,
              metadata: { orderId: id, actorId, reason: "admin_force_cancel_order" },
            },
            { idempotencyKey: `admin-force-cancel-order-${id}-${payment.id}` },
          );
        } catch (stripeErr) {
          const msg = stripeErr instanceof Error ? stripeErr.message : String(stripeErr);
          if (!msg.toLowerCase().includes("already been refunded")) {
            throw stripeErr;
          }
        }
      }

      const settledState = transitionPayment(pendingPaymentState, { type: "refund_completed" });
      await db
        .update(payments)
        .set({ state: settledState, updatedAt: new Date() })
        .where(eq(payments.id, payment.id));
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    logger.error("POST /api/v1/admin/orders/[id]/force-cancel failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Failed to force-cancel order" } },
      { status: 500 },
    );
  }
}
