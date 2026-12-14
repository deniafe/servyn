import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { createCommerceRepository } from "@servyn/domain-commerce";
import { asOrderId, asUserId } from "@servyn/core";
import { UpdateOrderTrackingInputSchema } from "@servyn/shared";
import { createLogger } from "@servyn/observability";
import { appErrorResponse } from "@/lib/api-guard";
import { requireRole } from "@/lib/auth";

const logger = createLogger({ service: "web", module: "api.seller.orders.tracking" });

/** PATCH /api/v1/seller/orders/[id]/tracking — update tracking info once shipped */
export async function PATCH(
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
  const parsed = UpdateOrderTrackingInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "Carrier and tracking number are required.",
        },
      },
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
    if (order.status !== "shipped" && order.status !== "delivered") {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "INVALID_TRANSITION",
            message: "Tracking details can only be edited after an order has shipped.",
          },
        },
        { status: 409 },
      );
    }

    const updated = await commerceRepo.updateOrderTracking(
      order.id,
      parsed.data.carrier,
      parsed.data.trackingNumber,
    );

    logger.info("order_tracking_updated", { orderId: id, sellerId: String(userId) });
    return NextResponse.json({
      ok: true,
      data: {
        trackingCarrier: updated.trackingCarrier ?? parsed.data.carrier,
        trackingNumber: updated.trackingNumber ?? parsed.data.trackingNumber,
      },
    });
  } catch (err) {
    logger.error("order_tracking_update_error", {
      id,
      error: err instanceof Error ? err.message : String(err),
    });
    return appErrorResponse(err);
  }
}
