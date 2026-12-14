import "server-only";
import { type NextRequest, NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { createAdminRepository } from "@servyn/domain-admin";
import { createLogger } from "@servyn/observability";
import { requireAdminApi } from "@/lib/admin-auth";


const logger = createLogger({ service: "web", module: "api.admin.vendors" });

export async function GET(req: NextRequest): Promise<NextResponse> {
  const gate = await requireAdminApi("admin.vendors.read");
  if (!gate.ok) return gate.response;

  const params = req.nextUrl.searchParams;
  const q = params.get("q") ?? undefined;
  const statusParam = params.get("status");
  const status =
    statusParam === "pending" || statusParam === "suspended" ? statusParam : "all";
  const cursor = params.get("cursor") ?? undefined;

  try {
    const repo = createAdminRepository(getDb());
    const vendors = await repo.findVendorsForAdmin({ q, status, cursor, limit: 50 });
    const serialized = vendors.map((v) => ({
      ...v,
      joinedAt: v.joinedAt instanceof Date ? v.joinedAt.toISOString() : String(v.joinedAt),
    }));
    return NextResponse.json({ ok: true, data: { vendors: serialized, total: serialized.length } });
  } catch (err) {
    logger.error("GET /api/v1/admin/vendors failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Failed" } },
      { status: 500 },
    );
  }
}
