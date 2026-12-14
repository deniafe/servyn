import "server-only";
import type { Metadata } from "next";
import { requireAdminPermission } from "@/lib/auth";
import { AdminForbiddenCard } from "@/components/admin/AdminForbiddenCard";
import { getDb } from "@servyn/db";
import { buildReconciliationSummary, createAdminRepository } from "@servyn/domain-admin";
import { AdminPaymentsClient } from "@/components/admin/payments/AdminPaymentsClient";

export const metadata: Metadata = {
  title: "Payments & payouts — Admin",
  robots: { index: false, follow: false },
};

interface Props {
  searchParams: Promise<{ state?: string }>;
}

export default async function AdminPaymentsPage({ searchParams }: Props) {
  const gate = await requireAdminPermission("admin.payments.read");
  if (!gate.allowed) return <AdminForbiddenCard />;

  const { state } = await searchParams;
  const repo = createAdminRepository(getDb());

  const [payments, webhookEvents, stuckPayments, failedWebhooks, breachedDisputes] =
    await Promise.all([
      repo.findPaymentsForAdmin({ state, limit: 50 }),
      repo.findWebhookEventsForAdmin({ provider: "stripe", limit: 500 }),
      repo.findStuckPaymentsForReconciliation(),
      repo.findFailedWebhookEventsForReconciliation(60, "stripe"),
      repo.findBreachedDisputesForReconciliation(48),
    ]);

  const serializedPayments = payments.map((p) => ({
    ...p,
    autoReleaseAt: p.autoReleaseAt
      ? p.autoReleaseAt instanceof Date
        ? p.autoReleaseAt.toISOString()
        : String(p.autoReleaseAt)
      : null,
    createdAt: p.createdAt instanceof Date ? p.createdAt.toISOString() : String(p.createdAt),
  }));

  const serializedEvents = webhookEvents.map((ev) => ({
    id: ev.id,
    eventId: ev.eventId,
    type: ev.type,
    state: ev.state,
    createdAt: ev.createdAt instanceof Date ? ev.createdAt.toISOString() : String(ev.createdAt),
  }));

  const exceptionsSummary = buildReconciliationSummary({
    stuckPayments,
    failedWebhooks,
    breachedDisputes,
  });

  return (
    <div>
      <div className="mb-7">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-gold-600">
          Admin console
        </p>
        <h1 className="mt-1 font-serif text-[clamp(1.5rem,2.5vw,2rem)] font-semibold text-ink">
          Payments &amp; payouts
        </h1>
        <p className="mt-1 text-[13.5px] text-mut">
          Payment states, manual release controls, Stripe webhook event log, and payout exception
          monitoring.
        </p>
      </div>
      <AdminPaymentsClient
        payments={serializedPayments}
        webhookEvents={serializedEvents}
        exceptionsSummary={exceptionsSummary}
      />
    </div>
  );
}
