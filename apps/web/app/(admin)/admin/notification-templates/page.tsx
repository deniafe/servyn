import "server-only";
import type { Metadata } from "next";
import { getDb, notifications, desc, sql } from "@servyn/db";
import { requireAdminPermission } from "@/lib/auth";
import { AdminForbiddenCard } from "@/components/admin/AdminForbiddenCard";
import { ADMIN_NOTIFICATION_TEMPLATES } from "@/lib/admin-notification-templates";
import {
  AdminNotificationTemplatesClient,
  type DeliverySummary,
  type TemplateInfo,
  type SendLogRow,
} from "@/components/admin/notification-templates/AdminNotificationTemplatesClient";

export const metadata: Metadata = {
  title: "Notification templates — Admin",
  robots: { index: false, follow: false },
};

export default async function AdminNotificationTemplatesPage() {
  const gate = await requireAdminPermission("admin.notifications.read");
  if (!gate.allowed) return <AdminForbiddenCard />;

  const db = getDb();
  const [countsRaw, recentRaw] = await Promise.all([
    db
      .select({
        type: notifications.type,
        channel: notifications.channel,
        total: sql<number>`count(*)::int`,
        failed: sql<number>`count(*) filter (where ${notifications.payload}->'data'->>'deliveryStatus' = 'failed' or ${notifications.payload}->>'deliveryStatus' = 'failed')::int`,
      })
      .from(notifications)
      .groupBy(notifications.type, notifications.channel)
      .catch(
        () =>
          [] as Array<{
            type: string;
            channel: string;
            total: number;
            failed: number;
          }>,
      ),
    db
      .select({
        id: notifications.id,
        userId: notifications.userId,
        channel: notifications.channel,
        type: notifications.type,
        createdAt: notifications.createdAt,
      })
      .from(notifications)
      .orderBy(desc(notifications.createdAt))
      .limit(250)
      .catch(
        () =>
          [] as Array<{
            id: string;
            userId: string;
            channel: string;
            type: string;
            createdAt: Date;
          }>,
      ),
  ]);

  const statsByType = new Map<string, { total: number; failed: number }>();
  let overallTotal = 0;
  let overallFailed = 0;

  for (const row of countsRaw) {
    const total = Number(row.total);
    const failed = Number(row.failed);
    overallTotal += total;
    overallFailed += failed;

    const existing = statsByType.get(row.type) ?? { total: 0, failed: 0 };
    statsByType.set(row.type, {
      total: existing.total + total,
      failed: existing.failed + failed,
    });
  }

  const templates: TemplateInfo[] = ADMIN_NOTIFICATION_TEMPLATES.map((t) => {
    const typeSet = new Set(t.dbTypes);
    let sendCount = 0;
    let failedCount = 0;
    for (const key of t.dbTypes) {
      const stat = statsByType.get(key);
      if (stat) {
        sendCount += stat.total;
        failedCount += stat.failed;
      }
    }
    const deliveredCount = Math.max(0, sendCount - failedCount);
    const deliveryRatePct =
      sendCount > 0 ? Math.round((deliveredCount / sendCount) * 100) : null;

    const recentLogs: SendLogRow[] = recentRaw
      .filter((r) => typeSet.has(r.type))
      .slice(0, 20)
      .map((r) => ({
        id: r.id,
        userId: r.userId,
        channel: r.channel,
        type: r.type,
        createdAt:
          r.createdAt instanceof Date ? r.createdAt.toISOString() : String(r.createdAt),
      }));

    return {
      id: t.id,
      description: t.description,
      channels: t.channels,
      sendCount,
      deliveredCount,
      failedCount,
      deliveryRatePct,
      recentLogs,
    };
  });

  const overallDelivered = Math.max(0, overallTotal - overallFailed);
  const deliverySummary: DeliverySummary = {
    totalSent: overallTotal,
    totalDelivered: overallDelivered,
    totalFailed: overallFailed,
    overallDeliveryRatePct:
      overallTotal > 0 ? Math.round((overallDelivered / overallTotal) * 100) : null,
  };

  return (
    <div>
      <div className="mb-7">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-gold-600">
          Admin console
        </p>
        <h1 className="mt-1 font-serif text-[clamp(1.5rem,2.5vw,2rem)] font-semibold text-ink">
          Notification templates
        </h1>
        <p className="mt-1 text-[13.5px] text-mut">
          View delivery rates, send logs, and preview outbound notification templates across
          channels.
        </p>
      </div>
      <AdminNotificationTemplatesClient
        templates={templates}
        deliverySummary={deliverySummary}
      />
    </div>
  );
}
