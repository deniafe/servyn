import "server-only";
import { type NextRequest, NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { createAdminRepository } from "@servyn/domain-admin";
import { createLogger } from "@servyn/observability";
import { requireAdminApi } from "@/lib/admin-auth";


const logger = createLogger({ service: "web", module: "api.admin.payments" });

export async function GET(req: NextRequest): Promise<NextResponse> {
  const gate = await requireAdminApi("admin.payments.read");
  if (!gate.ok) return gate.response;

  const params = req.nextUrl.searchParams;
  const state = params.get("state") ?? undefined;
  const cursor = params.get("cursor") ?? undefined;

  try {
    const repo = createAdminRepository(getDb());
    const paymentList = await repo.findPaymentsForAdmin({ state, cursor, limit: 50 });
    const serialized = paymentList.map((p) => ({
      ...p,
      createdAt: p.createdAt instanceof Date ? p.createdAt.toISOString() : String(p.createdAt),
    }));
    return NextResponse.json({ ok: true, data: { payments: serialized, total: serialized.length } });
  } catch (err) {
    logger.error("GET /api/v1/admin/payments failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Failed" } },
      { status: 500 },
    );
  }
}
