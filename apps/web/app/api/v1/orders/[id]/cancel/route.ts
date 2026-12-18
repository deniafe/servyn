import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { createCommerceRepository } from "@servyn/domain-commerce";
import { createPaymentsRepository, transitionPayment } from "@servyn/domain-payments";
import { asOrderId, asUserId } from "@servyn/core";
import { OrderCancelInputSchema } from "@servyn/shared";
import { createLogger } from "@servyn/observability";
import { appErrorResponse } from "@/lib/api-guard";
import { requireAuth } from "@/lib/auth";
import { appendStatusHistory, refundOrderPaymentIntent } from "@/lib/order-status";
import { getStripeClient } from "@/lib/stripe";
import { inngest } from "@/inngest/client";

const logger = createLogger({ service: "web", module: "api.orders.cancel" });

/** POST /api/v1/orders/[id]/cancel — customer cancel */
export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const session = await requireAuth();
  if (session.impersonatedBy) {
    return NextResponse.json(
      { ok: false, error: { code: "FORBIDDEN", message: "This action is disabled during read-only impersonation." } },
      { status: 403 },
    );
  }
  const { id } = await context.params;
  const userId = asUserId(session.identity.user.id);

  const body: unknown = await req.json().catch(() => ({}));
  const parsed = OrderCancelInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: { code: "VALIDATION_ERROR", message: "Invalid request." } },
      { status: 400 },
    );
  }

  try {
    const db = getDb();
    const commerceRepo = createCommerceRepository(db);

    const order = await commerceRepo.findOrderById(asOrderId(id));
    if (!order || String(order.customerId) !== String(userId)) {
      return NextResponse.json(
        { ok: false, error: { code: "NOT_FOUND", message: "Order not found." } },
        { status: 404 },
      );
    }
    if (!["confirmed", "processing"].includes(order.status)) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "INVALID_TRANSITION",
            message: "This order cannot be cancelled at its current stage.",
          },
        },
        { status: 409 },
      );
    }

    // U28: transition held/releasable → refund_pending BEFORE Stripe refund so async webhook & failure states stay consistent
    const paymentsRepo = createPaymentsRepository(db);
    let payment = await paymentsRepo.findPaymentByOrderId(order.id);
    let shouldRefund = true;

    if (
      payment &&
      (payment.state === "processing" || payment.state === "requires_payment") &&
      order.paymentIntentId
    ) {
      const stripe = getStripeClient();
      const pi = await stripe.paymentIntents.retrieve(order.paymentIntentId);
      if (pi.status === "succeeded") {
        if (payment.state === "processing") {
          const toHeld = transitionPayment(payment.state, { type: "payment_captured" });
          payment = await paymentsRepo.updatePaymentState(payment.id, toHeld, {
            heldAt: new Date(),
          });
        }
      } else {
        if (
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
        const toFailed = transitionPayment(payment.state, { type: "payment_failed" });
        await paymentsRepo.updatePaymentState(payment.id, toFailed);
        shouldRefund = false;
      }
    }

    if (shouldRefund && payment && (payment.state === "held" || payment.state === "releasable")) {
      const toPending = transitionPayment(payment.state, { type: "refund_initiated" });
      await paymentsRepo.updatePaymentState(payment.id, toPending);
      try {
        await inngest.send({
          name: "orders/auto-release-cancel",
          data: { paymentId: String(payment.id) },
        });
      } catch (inngestErr) {
        logger.warn("customer_cancel_inngest_auto_release_failed", {
          orderId: id,
          error: inngestErr instanceof Error ? inngestErr.message : String(inngestErr),
        });
      }
    }

    // Issue Stripe refund with deterministic idempotency key BEFORE mutating order status
    if (shouldRefund) {
      try {
        await refundOrderPaymentIntent(order, "customer-cancel");
      } catch (stripeErr) {
        const msg = stripeErr instanceof Error ? stripeErr.message : String(stripeErr);
        if (!msg.toLowerCase().includes("already been refunded")) {
          throw stripeErr;
        }
      }

      // Optimistic: refund_pending → refunded (Stripe refund confirmed synchronously for most cards; AD-30)
      if (payment) {
        const refreshed = await paymentsRepo.findPaymentByOrderId(order.id);
        if (refreshed && refreshed.state === "refund_pending") {
          const toRefunded = transitionPayment(refreshed.state, { type: "refund_completed" });
          await paymentsRepo.updatePaymentState(refreshed.id, toRefunded);
        }
      }
    }

    // Atomically transition to refunded/cancelled only if still in a cancellable state
    const delivery1 = appendStatusHistory(order.delivery, "cancelled");
    const finalDelivery = shouldRefund ? appendStatusHistory(delivery1, "refunded") : delivery1;
    const updated = shouldRefund
      ? await commerceRepo.cancelAndRefundOrderIfAllowed(
          order.id,
          ["confirmed", "processing"],
          finalDelivery,
        )
      : await commerceRepo.cancelOrderIfAllowed(
          order.id,
          ["confirmed", "processing"],
          finalDelivery,
        );
    if (!updated) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "INVALID_TRANSITION",
            message: "This order cannot be cancelled at its current stage.",
          },
        },
        { status: 409 },
      );
    }

    // Notify both parties (non-fatal)
    try {
      await inngest.send([
      {
        name: "notification/send",
        data: {
          userId: String(order.customerId),
          eventType: "order_cancelled",
          channels: ["in_app", "email"],
          inApp: { title: "Order cancelled", body: `Your order #${String(order.id).slice(0, 8).toUpperCase()} has been cancelled and a full refund initiated.`, url: `/orders/${String(order.id)}` },
        },
      },
      {
        name: "notification/send",
        data: {
          userId: String(order.sellerId),
          eventType: "order_cancelled",
          channels: ["in_app", "email"],
          inApp: { title: "Order cancelled by customer", body: `Order #${String(order.id).slice(0, 8).toUpperCase()} was cancelled by the customer.`, url: `/seller/orders/${String(order.id)}` },
        },
      },
    ]);
    } catch (notifyErr) {
      logger.warn("customer_cancel_notify_failed", {
        orderId: id,
        error: notifyErr instanceof Error ? notifyErr.message : String(notifyErr),
      });
    }

    logger.info("order_customer_cancel", { orderId: id, userId: String(userId) });
    return NextResponse.json({ ok: true });
  } catch (err) {
    logger.error("order_cancel_error", { id, userId: String(userId), error: err instanceof Error ? err.message : String(err) });
    return appErrorResponse(err);
  }
}
