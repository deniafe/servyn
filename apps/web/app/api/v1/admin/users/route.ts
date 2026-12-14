import "server-only";
import { type NextRequest, NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { createAdminRepository } from "@servyn/domain-admin";
import { createLogger } from "@servyn/observability";
import { requireAdminApi } from "@/lib/admin-auth";


const logger = createLogger({ service: "web", module: "api.admin.users" });

export async function GET(req: NextRequest): Promise<NextResponse> {
  const gate = await requireAdminApi("admin.users.read");
  if (!gate.ok) return gate.response;

  const params = req.nextUrl.searchParams;
  const q = params.get("q") ?? undefined;
  const cursor = params.get("cursor") ?? undefined;

  try {
    const repo = createAdminRepository(getDb());
    const userList = await repo.findUsersForAdmin({ q, cursor, limit: 50 });
    const serialized = userList.map((u) => ({
      ...u,
      joinedAt: u.joinedAt instanceof Date ? u.joinedAt.toISOString() : String(u.joinedAt),
    }));
    return NextResponse.json({ ok: true, data: { users: serialized, total: serialized.length } });
  } catch (err) {
    logger.error("GET /api/v1/admin/users failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Failed" } },
      { status: 500 },
    );
  }
}
