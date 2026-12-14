import "server-only";
import type { Metadata } from "next";
import { requireAdminPermission } from "@/lib/auth";
import { AdminForbiddenCard } from "@/components/admin/AdminForbiddenCard";
import { getDb } from "@servyn/db";
import { createAdminRepository } from "@servyn/domain-admin";
import type { SupportQueue, SupportTicketState } from "@servyn/domain-admin";
import { AdminSupportListClient } from "@/components/admin/support/AdminSupportListClient";

export const metadata: Metadata = {
  title: "Support queue — Admin",
  robots: { index: false, follow: false },
};

const VALID_QUEUES: SupportQueue[] = [
  "general",
  "payments",
  "disputes",
  "safety",
  "technical",
  "listing_reports",
];
const VALID_STATES: SupportTicketState[] = ["open", "in_progress", "resolved", "closed"];

interface Props {
  searchParams: Promise<{ queue?: string; state?: string }>;
}

export default async function AdminSupportPage({ searchParams }: Props) {
  const gate = await requireAdminPermission("admin.support.read");
  if (!gate.allowed) return <AdminForbiddenCard />;

  const { queue, state } = await searchParams;
  const repo = createAdminRepository(getDb());

  const validQueue = VALID_QUEUES.includes(queue as SupportQueue)
    ? (queue as SupportQueue)
    : undefined;
  const validState = VALID_STATES.includes(state as SupportTicketState)
    ? (state as SupportTicketState)
    : undefined;

  const tickets = await repo.findSupportTicketsForAdmin({
    queue: validQueue,
    state: validState,
    limit: 50,
  });

  const serialized = tickets.map((t) => ({
    id: t.id as string,
    subject: t.subject,
    state: t.state,
    queue: t.queue,
    createdAt:
      t.createdAt instanceof Date ? t.createdAt.toISOString() : String(t.createdAt),
    notes: t.notes ?? null,
  }));

  return (
    <div>
      <div className="mb-7">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-gold-600">
          Admin console
        </p>
        <h1 className="mt-1 font-serif text-[clamp(1.5rem,2.5vw,2rem)] font-semibold text-ink">
          Support queue
        </h1>
        <p className="mt-1 text-[13.5px] text-mut">
          Manage inbound support tickets across all queues.
        </p>
      </div>
      <AdminSupportListClient tickets={serialized} />
    </div>
  );
}
