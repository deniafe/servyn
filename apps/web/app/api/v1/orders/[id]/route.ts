import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { createCommerceRepository } from "@servyn/domain-commerce";
import { asOrderId } from "@servyn/core";
import { createLogger } from "@servyn/observability";
import { appErrorResponse } from "@/lib/api-guard";
import { getCurrentIdentity } from "@/lib/auth";
import { buildOrderDto } from "@/lib/order-status";
import { reconcileOrderPaymentIntent } from "@/lib/stripe-reconcile";

const logger = createLogger({ service: "web", module: "api.orders.id" });

/** GET /api/v1/orders/[id] — customer-scoped order detail */
export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const session = await getCurrentIdentity();
  if (!session) {
    return NextResponse.json(
      { ok: false, error: { code: "UNAUTHORIZED", message: "Sign in required." } },
      { status: 401 },
    );
  }

  const { id } = await context.params;

  try {
    const db = getDb();
    const commerceRepo = createCommerceRepository(db);

    let order = await commerceRepo.findOrderById(asOrderId(id));
    if (!order || String(order.customerId) !== session.identity.user.id) {
      return NextResponse.json(
        { ok: false, error: { code: "NOT_FOUND", message: "Order not found." } },
        { status: 404 },
      );
    }
    if (order.status === "pending" && order.paymentIntentId) {
      const reconciled = await reconcileOrderPaymentIntent(id, db);
      if (reconciled) {
        const refreshed = await commerceRepo.findOrderById(asOrderId(id));
        if (refreshed) order = refreshed;
      }
    }

    const orderDto = await buildOrderDto(db, order, { includePaymentState: true });

    return NextResponse.json({
      ok: true,
      data: { order: orderDto },
    });
  } catch (err) {
    logger.error("order_get_error", {
      userId: session.identity.user.id,
      id,
      error: err instanceof Error ? err.message : String(err),
    });
    return appErrorResponse(err);
  }
}
