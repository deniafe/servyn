import "server-only";
import { type NextRequest, NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { createAdminRepository } from "@servyn/domain-admin";
import { createLogger } from "@servyn/observability";
import { requireAdminApi } from "@/lib/admin-auth";


const logger = createLogger({ service: "web", module: "api.admin.bookings" });

export async function GET(req: NextRequest): Promise<NextResponse> {
  const gate = await requireAdminApi("admin.bookings.read");
  if (!gate.ok) return gate.response;

  const params = req.nextUrl.searchParams;
  const q = params.get("q") ?? undefined;
  const status = params.get("status") ?? undefined;
  const cursor = params.get("cursor") ?? undefined;

  try {
    const repo = createAdminRepository(getDb());
    const bookings = await repo.findBookingsForAdmin({ q, status, cursor, limit: 50 });
    const serialized = bookings.map((b) => ({
      ...b,
      bookedAt: b.bookedAt instanceof Date ? b.bookedAt.toISOString() : String(b.bookedAt),
    }));
    return NextResponse.json({ ok: true, data: { bookings: serialized, total: serialized.length } });
  } catch (err) {
    logger.error("GET /api/v1/admin/bookings failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Failed" } },
      { status: 500 },
    );
  }
}
