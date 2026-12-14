import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { createCommerceRepository } from "@servyn/domain-commerce";
import { asOrderId, asUserId } from "@servyn/core";
import { MarkShippedInputSchema } from "@servyn/shared";
import { createLogger } from "@servyn/observability";
import { appErrorResponse } from "@/lib/api-guard";
import { requireRole } from "@/lib/auth";
import { appendStatusHistory } from "@/lib/order-status";
import { inngest } from "@/inngest/client";

const logger = createLogger({ service: "web", module: "api.seller.orders.ship" });

/** POST /api/v1/seller/orders/[id]/ship — mark shipped */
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
  const parsed = MarkShippedInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: { code: "VALIDATION_ERROR", message: "Carrier and tracking number are required." } },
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
    if (!["confirmed", "processing"].includes(order.status)) {
      return NextResponse.json(
        { ok: false, error: { code: "INVALID_TRANSITION", message: "Order cannot be marked as shipped from its current state." } },
        { status: 409 },
      );
    }

    const delivery = appendStatusHistory(order.delivery, "shipped");
    const updated = await commerceRepo.markOrderShipped(
      order.id,
      parsed.data.carrier,
      parsed.data.trackingNumber,
      delivery,
    );

    await inngest.send({
      name: "notification/send",
      data: {
        userId: String(order.customerId),
        eventType: "order_shipped",
        channels: ["in_app", "email"],
        inApp: {
          title: "Your order has shipped!",
          body: `Order #${String(order.id).slice(0, 8).toUpperCase()} is on its way. Carrier: ${parsed.data.carrier}, tracking: ${parsed.data.trackingNumber}.`,
          url: `/orders/${String(order.id)}`,
        },
      },
    });

    logger.info("order_shipped", { orderId: id, sellerId: String(userId) });
    return NextResponse.json({
      ok: true,
      data: {
        order: {
          id: String(updated.id),
          status: updated.status,
          trackingCarrier: updated.trackingCarrier,
          trackingNumber: updated.trackingNumber,
        },
      },
    });
  } catch (err) {
    logger.error("order_ship_error", { id, error: err instanceof Error ? err.message : String(err) });
    return appErrorResponse(err);
  }
}
