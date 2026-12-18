import "server-only";
import { Suspense } from "react";
import { forbidden } from "next/navigation";
import type { Metadata } from "next";
import { requireAdminPermission } from "@/lib/auth";
import { desc, eq, getDb, supportTickets, users } from "@servyn/db";
import { createAdminRepository } from "@servyn/domain-admin";
import { ERASURE_TICKET_SUBJECT } from "@servyn/domain-gdpr";
import { AdminDataRightsClient } from "@/components/admin/users/AdminDataRightsClient";

export const metadata: Metadata = {
  title: "Data rights — Admin",
  robots: { index: false, follow: false },
};

async function AdminDataRightsContent() {
  const gate = await requireAdminPermission("admin.data_rights.manage");
  if (!gate.allowed) forbidden();

  const db = getDb();
  const repo = createAdminRepository(db);
  const [gdprJobs, auditJobs, erasureRows] = await Promise.all([
    repo.findExportJobsForAdmin({ kind: "gdpr_export", limit: 50 }),
    repo.findExportJobsForAdmin({ kind: "audit_log", limit: 25 }),
    db
      .select({
        id: supportTickets.id,
        userId: supportTickets.userId,
        userEmail: users.email,
        userStatus: users.status,
        state: supportTickets.state,
        createdAt: supportTickets.createdAt,
      })
      .from(supportTickets)
      .leftJoin(users, eq(supportTickets.userId, users.id))
      .where(eq(supportTickets.subject, ERASURE_TICKET_SUBJECT))
      .orderBy(desc(supportTickets.createdAt))
      .limit(50),
  ]);
  const exportJobs = [...gdprJobs, ...auditJobs].sort((a, b) => {
    const aMs = a.createdAt instanceof Date ? a.createdAt.getTime() : Date.parse(String(a.createdAt));
    const bMs = b.createdAt instanceof Date ? b.createdAt.getTime() : Date.parse(String(b.createdAt));
    return bMs - aMs;
  });

  const serialized = exportJobs.map((j) => ({
    id: j.id as string,
    kind: j.kind,
    state: j.state,
    objectKey: j.objectKey,
    createdAt:
      j.createdAt instanceof Date ? j.createdAt.toISOString() : String(j.createdAt),
  }));

  const serializedErasures = erasureRows.map((r) => ({
    id: r.id,
    userId: r.userId,
    userEmail: r.userStatus === "deleted" ? "Anonymised (deleted)" : (r.userEmail ?? r.userId),
    state: r.state,
    createdAt: r.createdAt instanceof Date ? r.createdAt.toISOString() : String(r.createdAt),
  }));

  return (
    <div>
      <div className="mb-7">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-gold-600">
          Admin console
        </p>
        <h1 className="mt-1 font-serif text-[clamp(1.5rem,2.5vw,2rem)] font-semibold text-ink">
          Data rights
        </h1>
        <p className="mt-1 text-[13.5px] text-mut">
          GDPR export jobs and erasure requests (Subject Access Requests).
        </p>
      </div>
      <AdminDataRightsClient exportJobs={serialized} erasureRequests={serializedErasures} />
    </div>
  );
}

export default function AdminDataRightsPage() {
  return (
    <Suspense fallback={<div className="h-64 animate-pulse rounded-lg bg-surface" />}>
      <AdminDataRightsContent />
    </Suspense>
  );
}
