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

    const delivery1 = appendStatusHistory(order.delivery, "cancelled");
    const delivery2 = appendStatusHistory(delivery1, "refunded");
    const updated = await commerceRepo.cancelAndRefundOrderIfAllowed(
      order.id,
      ["pending", "confirmed", "processing"],
      delivery2,
    );
    if (!updated) {
      return NextResponse.json(
        { ok: false, error: { code: "INVALID_TRANSITION", message: "This order cannot be cancelled." } },
        { status: 409 },
      );
    }

    // U28: transition held/releasable → refund_pending BEFORE Stripe refund
    const paymentsRepo = createPaymentsRepository(db);
    const payment = await paymentsRepo.findPaymentByOrderId(order.id);
    if (payment && (payment.state === "held" || payment.state === "releasable")) {
      const toPending = transitionPayment(payment.state, { type: "refund_initiated" });
      await paymentsRepo.updatePaymentState(payment.id, toPending);
      await inngest.send({
        name: "orders/auto-release-cancel",
        data: { paymentId: String(payment.id) },
      });
    }

    await refundOrderPaymentIntent(order, "seller-cancel");

    // Optimistic: refund_pending → refunded (AD-30)
    if (payment) {
      const refreshed = await paymentsRepo.findPaymentByOrderId(order.id);
      if (refreshed && refreshed.state === "refund_pending") {
        const toRefunded = transitionPayment(refreshed.state, { type: "refund_completed" });
        await paymentsRepo.updatePaymentState(refreshed.id, toRefunded);
      }
    }

    await inngest.send([
      {
        name: "notification/send",
        data: {
          userId: String(order.customerId),
          eventType: "order_cancelled",
          channels: ["in_app", "email"],
          inApp: {
            title: "Order cancelled",
            body: `Order #${String(order.id).slice(0, 8).toUpperCase()} was cancelled by the seller. A full refund has been initiated.`,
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

    logger.info("seller_order_cancel", { orderId: id, sellerId: String(userId) });
    return NextResponse.json({ ok: true });
  } catch (err) {
    logger.error("seller_order_cancel_error", { id, error: err instanceof Error ? err.message : String(err) });
    return appErrorResponse(err);
  }
}
