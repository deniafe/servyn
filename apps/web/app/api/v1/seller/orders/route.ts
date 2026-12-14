import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { createCommerceRepository } from "@servyn/domain-commerce";
import { asUserId } from "@servyn/core";
import { createLogger } from "@servyn/observability";
import { appErrorResponse } from "@/lib/api-guard";
import { requireRole } from "@/lib/auth";
import { buildOrderDtos, parseOrderStatusFilter } from "@/lib/order-status";

const logger = createLogger({ service: "web", module: "api.seller.orders" });

/** GET /api/v1/seller/orders — list seller's orders */
export async function GET(req: NextRequest): Promise<NextResponse> {
  const gate = await requireRole("seller", {});
  if (!gate.allowed) {
    return NextResponse.json(
      { ok: false, error: { code: "FORBIDDEN", message: "Seller role required." } },
      { status: 403 },
    );
  }

  const statusFilter = parseOrderStatusFilter(req.nextUrl.searchParams.get("status"));
  const userId = asUserId(gate.session.identity.user.id);

  try {
    const db = getDb();
    const commerceRepo = createCommerceRepository(db);

    const allOrders = await commerceRepo.findOrdersBySellerId(userId, statusFilter);
    const orderDtos = await buildOrderDtos(db, allOrders, {
      includeCustomerDisplayName: true,
    });

    return NextResponse.json({ ok: true, data: { orders: orderDtos } });
  } catch (err) {
    logger.error("seller_orders_list_error", {
      userId: String(userId),
      error: err instanceof Error ? err.message : String(err),
    });
    return appErrorResponse(err);
  }
}
