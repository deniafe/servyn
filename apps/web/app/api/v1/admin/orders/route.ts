import "server-only";
import { type NextRequest, NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { createAdminRepository } from "@servyn/domain-admin";
import { createLogger } from "@servyn/observability";
import { requireAdminApi } from "@/lib/admin-auth";


const logger = createLogger({ service: "web", module: "api.admin.orders" });

export async function GET(req: NextRequest): Promise<NextResponse> {
  const gate = await requireAdminApi("admin.orders.read");
  if (!gate.ok) return gate.response;

  const params = req.nextUrl.searchParams;
  const q = params.get("q") ?? undefined;
  const status = params.get("status") ?? undefined;
  const cursor = params.get("cursor") ?? undefined;

  try {
    const repo = createAdminRepository(getDb());
    const orderList = await repo.findOrdersForAdmin({ q, status, cursor, limit: 50 });
    const serialized = orderList.map((o) => ({
      ...o,
      placedAt: o.placedAt instanceof Date ? o.placedAt.toISOString() : String(o.placedAt),
    }));
    return NextResponse.json({ ok: true, data: { orders: serialized, total: serialized.length } });
  } catch (err) {
    logger.error("GET /api/v1/admin/orders failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Failed" } },
      { status: 500 },
    );
  }
}
