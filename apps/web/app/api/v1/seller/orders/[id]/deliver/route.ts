import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { createCommerceRepository } from "@servyn/domain-commerce";
import { createProductRepository } from "@servyn/domain-catalog";
import { createPaymentsRepository, transitionPayment } from "@servyn/domain-payments";
import { asOrderId, asUserId } from "@servyn/core";
import { createLogger } from "@servyn/observability";
import { appErrorResponse } from "@/lib/api-guard";
import { requireRole } from "@/lib/auth";
import { appendStatusHistory } from "@/lib/order-status";
import { orderAutoReleaseWindowMs } from "@/lib/release-rules";
import { inngest } from "@/inngest/client";

const logger = createLogger({ service: "web", module: "api.seller.orders.deliver" });

/** POST /api/v1/seller/orders/[id]/deliver — mark delivered */
export async function POST(
  _req: NextRequest,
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
    if (order.status !== "shipped") {
      return NextResponse.json(
        { ok: false, error: { code: "INVALID_TRANSITION", message: "Only shipped orders can be marked as delivered." } },
        { status: 409 },
      );
    }

    const delivery = appendStatusHistory(order.delivery, "delivered");
    await commerceRepo.markOrderDelivered(order.id, delivery);

    // U28: drive payment FSM held → releasable and schedule 7-day auto-release
    const paymentsRepo = createPaymentsRepository(db);
    const payment = await paymentsRepo.findPaymentByOrderId(order.id);
    if (payment && payment.state === "held") {
      const releaseAt = new Date(Date.now() + orderAutoReleaseWindowMs());
      const nextState = transitionPayment(payment.state, { type: "release_requested" });
      await paymentsRepo.updatePaymentState(payment.id, nextState, {
        releasableAt: releaseAt,
        releaseBasis: "delivery",
      });
      await inngest.send({
        name: "orders/auto-release",
        data: {
          paymentId: String(payment.id),
          orderId: String(order.id),
          releaseAt: releaseAt.toISOString(),
        },
      });
    }

    const orderItems = await commerceRepo.findOrderItemsByOrderId(order.id);
    let productTitle = "your order";
    if (orderItems[0]?.productId) {
      const product = await createProductRepository(db)
        .findProductById(String(orderItems[0].productId))
        .catch(() => null);
      if (product?.title) productTitle = product.title;
    }

    await inngest.send([
      {
        name: "notification/send",
        data: {
          userId: String(order.customerId),
          eventType: "order_delivered",
          channels: ["in_app", "email"],
          inApp: {
            title: "Order delivered",
            body: `Order #${String(order.id).slice(0, 8).toUpperCase()} has been marked as delivered.`,
            url: `/orders/${String(order.id)}`,
          },
        },
      },
      {
        name: "order/delivered",
        data: {
          orderId: String(order.id),
          customerId: String(order.customerId),
          productTitle,
          sellerId: String(order.sellerId),
        },
      },
    ]);

    logger.info("order_delivered", { orderId: id, sellerId: String(userId) });
    return NextResponse.json({ ok: true });
  } catch (err) {
    logger.error("order_deliver_error", { id, error: err instanceof Error ? err.message : String(err) });
    return appErrorResponse(err);
  }
}
