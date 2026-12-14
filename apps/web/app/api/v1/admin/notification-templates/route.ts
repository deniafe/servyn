import "server-only";
import { NextResponse } from "next/server";
import { getDb, notifications } from "@servyn/db";
import { sql } from "@servyn/db";
import { createLogger } from "@servyn/observability";
import { requireAdminApi } from "@/lib/admin-auth";
import { ADMIN_NOTIFICATION_TEMPLATES } from "@/lib/admin-notification-templates";

const logger = createLogger({ service: "web", module: "api.admin.notification-templates" });

export async function GET(): Promise<NextResponse> {
  const gate = await requireAdminApi("admin.notifications.read");
  if (!gate.ok) return gate.response;

  try {
    const db = getDb();
    const countRows = await db
      .select({
        type: notifications.type,
        count: sql<number>`cast(count(*) as int)`,
      })
      .from(notifications)
      .groupBy(notifications.type);

    const countMap = new Map(countRows.map((r) => [r.type, Number(r.count)]));

    const templates = ADMIN_NOTIFICATION_TEMPLATES.map((t) => ({
      id: t.id,
      description: t.description,
      channels: t.channels,
      sendCount: t.dbTypes.reduce((sum, key) => sum + (countMap.get(key) ?? 0), 0),
    }));

    return NextResponse.json({ ok: true, data: { templates } });
  } catch (err) {
    logger.error("GET /api/v1/admin/notification-templates failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Failed" } },
      { status: 500 },
    );
  }
}
