import "server-only";
import type { Metadata } from "next";
import { forbidden, notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireAdminPermission } from "@/lib/auth";
import { getDb } from "@servyn/db";
import { createAdminRepository } from "@servyn/domain-admin";
import { asSupportTicketId } from "@servyn/core";
import { AdminSupportDetailClient } from "@/components/admin/support/AdminSupportDetailClient";

export const metadata: Metadata = {
  title: "Support ticket — Admin",
  robots: { index: false, follow: false },
};

interface Props {
  params: Promise<{ id: string }>;
}

export default async function AdminSupportDetailPage({ params }: Props) {
  const gate = await requireAdminPermission("admin.support.read");
  if (!gate.allowed) forbidden();

  const { id } = await params;
  const repo = createAdminRepository(getDb());

  let ticketId;
  try {
    ticketId = asSupportTicketId(id);
  } catch {
    notFound();
  }

  const [ticket, adminAssignees] = await Promise.all([
    repo.findSupportTicketDetailById(ticketId),
    repo.listAdminAssignees().catch(() => [] as Array<{ id: string; email: string }>),
  ]);
  if (!ticket) notFound();

  const maskEmail = (email: string | null) => {
    if (!email) return null;
    const [local, domain] = email.split("@");
    if (!local || !domain) return "***";
    return `${local.slice(0, Math.min(2, local.length))}***@${domain}`;
  };

  const serialized = {
    id: ticket.id as string,
    subject: ticket.subject,
    body: ticket.body,
    state: ticket.state,
    queue: ticket.queue,
    assignedAdminId: ticket.assignedAdminId,
    maskedReporterEmail: maskEmail(ticket.reporterEmail),
    notes: ticket.notes,
    createdAt:
      ticket.createdAt instanceof Date
        ? ticket.createdAt.toISOString()
        : String(ticket.createdAt),
  };

  return (
    <div>
      <Link
        href="/admin/support"
        className="mb-6 inline-flex items-center gap-1.5 text-[13px] font-medium text-mut hover:text-ink"
      >
        <ArrowLeft className="size-3.5" strokeWidth={1.75} />
        Support queue
      </Link>

      <div className="mb-7">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-gold-600">
          Admin console
        </p>
        <h1 className="mt-1 font-serif text-[clamp(1.4rem,2.2vw,1.8rem)] font-semibold text-ink">
          {ticket.subject}
        </h1>
        <p className="mt-1 text-[13.5px] text-mut">
          Ticket {ticket.id.slice(0, 10)}…
        </p>
      </div>

      <AdminSupportDetailClient ticket={serialized} adminAssignees={adminAssignees} />
    </div>
  );
}
