import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { createCommerceRepository } from "@servyn/domain-commerce";
import { asOrderId, asUserId } from "@servyn/core";
import { RequestReturnInputSchema } from "@servyn/shared";
import { createLogger } from "@servyn/observability";
import { appErrorResponse } from "@/lib/api-guard";
import { requireAuth } from "@/lib/auth";
import { appendStatusHistory } from "@/lib/order-status";
import { inngest } from "@/inngest/client";

const logger = createLogger({ service: "web", module: "api.orders.return" });

/** POST /api/v1/orders/[id]/return — customer return request */
export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const session = await requireAuth();
  const { id } = await context.params;
  const userId = asUserId(session.identity.user.id);

  const body: unknown = await req.json().catch(() => ({}));
  const parsed = RequestReturnInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: { code: "VALIDATION_ERROR", message: parsed.error.issues[0]?.message ?? "Invalid request." } },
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
    if (order.status !== "delivered") {
      return NextResponse.json(
        { ok: false, error: { code: "INVALID_TRANSITION", message: "Returns can only be requested for delivered orders." } },
        { status: 409 },
      );
    }
    if (order.returnRequestedAt) {
      return NextResponse.json(
        { ok: false, error: { code: "CONFLICT", message: "A return request is already pending." } },
        { status: 409 },
      );
    }

    const delivery = appendStatusHistory(order.delivery, "return_requested");
    await commerceRepo.setReturnRequested(order.id, parsed.data.reason, delivery);

    await inngest.send({
      name: "notification/send",
      data: {
        userId: String(order.sellerId),
        eventType: "return_requested",
        channels: ["in_app", "email"],
        inApp: {
          title: "Return requested",
          body: `A customer has requested a return for order #${String(order.id).slice(0, 8).toUpperCase()}.`,
          url: `/seller/orders/${String(order.id)}`,
        },
      },
    });

    logger.info("order_return_requested", { orderId: id, userId: String(userId) });
    return NextResponse.json({ ok: true });
  } catch (err) {
    logger.error("order_return_error", { id, error: err instanceof Error ? err.message : String(err) });
    return appErrorResponse(err);
  }
}
