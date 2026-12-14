import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { createCommerceRepository } from "@servyn/domain-commerce";
import { asOrderId, asUserId } from "@servyn/core";
import { createLogger } from "@servyn/observability";
import { appErrorResponse } from "@/lib/api-guard";
import { requireRole } from "@/lib/auth";
import { appendStatusHistory } from "@/lib/order-status";

const logger = createLogger({ service: "web", module: "api.seller.orders.process" });

/** POST /api/v1/seller/orders/[id]/process — move to processing */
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
    if (order.status !== "confirmed") {
      return NextResponse.json(
        { ok: false, error: { code: "INVALID_TRANSITION", message: "Order cannot be moved to processing from its current state." } },
        { status: 409 },
      );
    }

    const delivery = appendStatusHistory(order.delivery, "processing");
    const updated = await commerceRepo.markOrderProcessing(order.id, delivery);

    logger.info("order_processing", { orderId: id, sellerId: String(userId) });
    return NextResponse.json({ ok: true, data: { status: updated.status } });
  } catch (err) {
    logger.error("order_process_error", { id, error: err instanceof Error ? err.message : String(err) });
    return appErrorResponse(err);
  }
}
