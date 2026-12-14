import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { createCommerceRepository } from "@servyn/domain-commerce";
import { asOrderId, asUserId } from "@servyn/core";
import { DeclineReturnInputSchema } from "@servyn/shared";
import { createLogger } from "@servyn/observability";
import { appErrorResponse } from "@/lib/api-guard";
import { requireRole } from "@/lib/auth";
import { appendStatusHistory } from "@/lib/order-status";
import { inngest } from "@/inngest/client";

const logger = createLogger({ service: "web", module: "api.seller.orders.return-decline" });

/** POST /api/v1/seller/orders/[id]/return-decline — decline return request */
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
  const parsed = DeclineReturnInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: { code: "VALIDATION_ERROR", message: parsed.error.issues[0]?.message ?? "Decline reason required." } },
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
    if (!order.returnRequestedAt) {
      return NextResponse.json(
        { ok: false, error: { code: "INVALID_TRANSITION", message: "No return request on this order." } },
        { status: 409 },
      );
    }

    const delivery = appendStatusHistory(order.delivery, "return_declined");
    await commerceRepo.clearReturnRequest(order.id, delivery);

    await inngest.send({
      name: "notification/send",
      data: {
        userId: String(order.customerId),
        eventType: "order_cancelled",
        channels: ["in_app", "email"],
        inApp: {
          title: "Return request declined",
          body: `The seller has declined your return request for order #${String(order.id).slice(0, 8).toUpperCase()}.`,
          url: `/orders/${String(order.id)}`,
        },
      },
    });

    logger.info("return_declined", { orderId: id, sellerId: String(userId) });
    return NextResponse.json({ ok: true });
  } catch (err) {
    logger.error("return_decline_error", { id, error: err instanceof Error ? err.message : String(err) });
    return appErrorResponse(err);
  }
}
