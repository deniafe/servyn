import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { createCommerceRepository } from "@servyn/domain-commerce";
import { createAdminRepository } from "@servyn/domain-admin";
import { asOrderId, asUserId } from "@servyn/core";
import { ReportOrderInputSchema } from "@servyn/shared";
import { createLogger } from "@servyn/observability";
import { appErrorResponse } from "@/lib/api-guard";
import { requireAuth } from "@/lib/auth";

const logger = createLogger({ service: "web", module: "api.orders.report" });

/** POST /api/v1/orders/[id]/report — customer report problem */
export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const session = await requireAuth();
  const { id } = await context.params;
  const userId = asUserId(session.identity.user.id);

  const body: unknown = await req.json().catch(() => ({}));
  const parsed = ReportOrderInputSchema.safeParse(body);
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

    const adminRepo = createAdminRepository(db);
    await adminRepo.insertSupportTicket({
      userId,
      subject: `Order report: #${String(order.id).slice(0, 8).toUpperCase()} — ${parsed.data.description}`,
      state: "open",
      queue: "general",
    });

    logger.info("order_reported", { orderId: id, userId: String(userId) });
    return NextResponse.json({ ok: true });
  } catch (err) {
    logger.error("order_report_error", { id, error: err instanceof Error ? err.message : String(err) });
    return appErrorResponse(err);
  }
}
