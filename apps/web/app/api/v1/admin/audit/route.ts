import "server-only";
import { type NextRequest, NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { createAdminRepository } from "@servyn/domain-admin";
import { createLogger } from "@servyn/observability";
import { requireAdminApi } from "@/lib/admin-auth";


const logger = createLogger({ service: "web", module: "api.admin.audit" });

export async function GET(req: NextRequest): Promise<NextResponse> {
  const gate = await requireAdminApi("admin.audit.read");
  if (!gate.ok) return gate.response;

  const params = req.nextUrl.searchParams;
  const resourceType = params.get("resourceType") ?? undefined;
  const actorEmail = params.get("actorEmail") ?? undefined;
  const cursorParam = params.get("cursor");
  const cursor = cursorParam ? parseInt(cursorParam, 10) : undefined;

  try {
    const repo = createAdminRepository(getDb());
    const result = await repo.findAuditLogPaginated({
      resourceType,
      actorEmail,
      cursor,
      limit: 50,
    });
    return NextResponse.json({ ok: true, data: result });
  } catch (err) {
    logger.error("GET /api/v1/admin/audit failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Failed" } },
      { status: 500 },
    );
  }
}
