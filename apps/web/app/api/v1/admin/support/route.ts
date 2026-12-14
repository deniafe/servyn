import "server-only";
import { type NextRequest, NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { createAdminRepository } from "@servyn/domain-admin";
import { createLogger } from "@servyn/observability";
import { requireAdminApi } from "@/lib/admin-auth";
import { SupportQueueSchema, SupportTicketStateSchema } from "@servyn/domain-admin";


const logger = createLogger({ service: "web", module: "api.admin.support" });

export async function GET(req: NextRequest): Promise<NextResponse> {
  const gate = await requireAdminApi("admin.support.read");
  if (!gate.ok) return gate.response;

  const params = req.nextUrl.searchParams;
  const queueParam = params.get("queue");
  const stateParam = params.get("state");
  const cursor = params.get("cursor") ?? undefined;

  const queue = queueParam ? SupportQueueSchema.safeParse(queueParam).data : undefined;
  const state = stateParam ? SupportTicketStateSchema.safeParse(stateParam).data : undefined;

  try {
    const repo = createAdminRepository(getDb());
    const tickets = await repo.findSupportTicketsForAdmin({ queue, state, cursor, limit: 50 });
    const serialized = tickets.map((t) => ({
      ...t,
      createdAt: t.createdAt instanceof Date ? t.createdAt.toISOString() : String(t.createdAt),
      updatedAt: t.updatedAt instanceof Date ? t.updatedAt.toISOString() : String(t.updatedAt),
    }));
    return NextResponse.json({ ok: true, data: { tickets: serialized, total: serialized.length } });
  } catch (err) {
    logger.error("GET /api/v1/admin/support failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Failed" } },
      { status: 500 },
    );
  }
}
