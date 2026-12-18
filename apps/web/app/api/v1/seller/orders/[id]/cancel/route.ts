import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { createCommerceRepository } from "@servyn/domain-commerce";
import { createPaymentsRepository, transitionPayment } from "@servyn/domain-payments";
import { asOrderId, asUserId } from "@servyn/core";
import { OrderCancelInputSchema } from "@servyn/shared";
import { createLogger } from "@servyn/observability";
import { appErrorResponse } from "@/lib/api-guard";
import { requireRole } from "@/lib/auth";
import { appendStatusHistory, refundOrderPaymentIntent } from "@/lib/order-status";
import { getStripeClient } from "@/lib/stripe";
import { inngest } from "@/inngest/client";

const logger = createLogger({ service: "web", module: "api.seller.orders.cancel" });

/** POST /api/v1/seller/orders/[id]/cancel — seller cancel + refund */
export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const gate = await requireRole("seller", {});
  if (!gate.allowed) {
    return NextResponse.json(
      { ok: false, error: { code: "FORBIDDEN", message: "Seller role required." } },
      { status: 403 },
    );
  }
  if (gate.session.impersonatedBy) {
    return NextResponse.json(
      { ok: false, error: { code: "IMPERSONATION_READ_ONLY", message: "Actions are disabled while impersonating a user." } },
      { status: 403 },
    );
  }
  const { id } = await context.params;
  const userId = asUserId(gate.session.identity.user.id);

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
    if (!order || String(order.sellerId) !== String(userId)) {
      return NextResponse.json(
        { ok: false, error: { code: "NOT_FOUND", message: "Order not found." } },
        { status: 404 },
      );
    }
    if (order.status === "shipped" || order.status === "delivered" || order.status === "cancelled" || order.status === "refunded") {
      return NextResponse.json(
        { ok: false, error: { code: "INVALID_TRANSITION", message: "This order cannot be cancelled." } },
        { status: 409 },
      );
    }

    const paymentsRepo = createPaymentsRepository(db);
    let payment = await paymentsRepo.findPaymentByOrderId(order.id);
    let wasRefunded = !order.paymentIntentId;

    if (order.paymentIntentId) {
      const stripe = getStripeClient();
      const pi = await stripe.paymentIntents.retrieve(order.paymentIntentId);

      if (pi.status === "succeeded") {
        if (payment && payment.state === "processing") {
          const toHeld = transitionPayment(payment.state, { type: "payment_captured" });
          payment = await paymentsRepo.updatePaymentState(payment.id, toHeld, {
            heldAt: new Date(),
          });
        }
        if (payment && (payment.state === "held" || payment.state === "releasable")) {
          const toPending = transitionPayment(payment.state, { type: "refund_initiated" });
          payment = await paymentsRepo.updatePaymentState(payment.id, toPending);
          try {
            await inngest.send({
              name: "orders/auto-release-cancel",
              data: { paymentId: String(payment.id) },
            });
          } catch (inngestErr) {
            logger.warn("seller_cancel_inngest_auto_release_failed", {
              orderId: id,
              error: inngestErr instanceof Error ? inngestErr.message : String(inngestErr),
            });
          }
        }

        try {
          await refundOrderPaymentIntent(order, "seller-cancel");
        } catch (stripeErr) {
          const msg = stripeErr instanceof Error ? stripeErr.message : String(stripeErr);
          if (!msg.toLowerCase().includes("already been refunded")) {
            throw stripeErr;
          }
        }

        if (payment && payment.state === "refund_pending") {
          const toRefunded = transitionPayment(payment.state, { type: "refund_completed" });
          await paymentsRepo.updatePaymentState(payment.id, toRefunded);
        }
        wasRefunded = true;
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
        if (payment && (payment.state === "requires_payment" || payment.state === "processing")) {
          const toFailed = transitionPayment(payment.state, { type: "payment_failed" });
          await paymentsRepo.updatePaymentState(payment.id, toFailed);
        }
        wasRefunded = false;
      }
    }

    const delivery1 = appendStatusHistory(order.delivery, "cancelled");
    const finalDelivery = wasRefunded ? appendStatusHistory(delivery1, "refunded") : delivery1;
    const updated = wasRefunded
      ? await commerceRepo.cancelAndRefundOrderIfAllowed(
          order.id,
          ["pending", "confirmed", "processing"],
          finalDelivery,
        )
      : await commerceRepo.cancelOrderIfAllowed(
          order.id,
          ["pending", "confirmed", "processing"],
          finalDelivery,
        );

    if (!updated) {
      return NextResponse.json(
        { ok: false, error: { code: "INVALID_TRANSITION", message: "This order cannot be cancelled." } },
        { status: 409 },
      );
    }

    try {
      await inngest.send([
        {
          name: "notification/send",
          data: {
            userId: String(order.customerId),
            eventType: "order_cancelled",
            channels: ["in_app", "email"],
            inApp: {
              title: "Order cancelled",
              body: wasRefunded
                ? `Order #${String(order.id).slice(0, 8).toUpperCase()} was cancelled by the seller. A full refund has been initiated.`
                : `Order #${String(order.id).slice(0, 8).toUpperCase()} was cancelled by the seller.`,
              url: `/orders/${String(order.id)}`,
            },
          },
        },
        {
          name: "notification/send",
          data: {
            userId: String(order.sellerId),
            eventType: "order_cancelled",
            channels: ["in_app"],
            inApp: {
              title: "Order cancelled",
              body: `You have cancelled order #${String(order.id).slice(0, 8).toUpperCase()}.`,
              url: `/seller/orders/${String(order.id)}`,
            },
          },
        },
      ]);
    } catch (notifyErr) {
      logger.warn("seller_cancel_notify_failed", {
        orderId: id,
        error: notifyErr instanceof Error ? notifyErr.message : String(notifyErr),
      });
    }

    logger.info("seller_order_cancel", { orderId: id, sellerId: String(userId), wasRefunded });
    return NextResponse.json({
      ok: true,
      data: {
        status: wasRefunded ? "refunded" : "cancelled",
        paymentState: payment ? (wasRefunded ? "refunded" : "error") : null,
      },
    });
  } catch (err) {
    logger.error("seller_order_cancel_error", { id, error: err instanceof Error ? err.message : String(err) });
    return appErrorResponse(err);
  }
}
