import "server-only";
import { Suspense } from "react";
import type { Metadata } from "next";
import { requireAdminPermission } from "@/lib/auth";
import { AdminForbiddenCard } from "@/components/admin/AdminForbiddenCard";
import { getDb } from "@servyn/db";
import { createAdminRepository } from "@servyn/domain-admin";
import { AdminDataRightsClient } from "@/components/admin/users/AdminDataRightsClient";

export const metadata: Metadata = {
  title: "Data rights — Admin",
  robots: { index: false, follow: false },
};

async function AdminDataRightsContent() {
  const gate = await requireAdminPermission("admin.data_rights.manage");
  if (!gate.allowed) return <AdminForbiddenCard />;

  const repo = createAdminRepository(getDb());
  const [gdprJobs, auditJobs] = await Promise.all([
    repo.findExportJobsForAdmin({ kind: "gdpr_export", limit: 50 }),
    repo.findExportJobsForAdmin({ kind: "audit_log", limit: 25 }),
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
      <AdminDataRightsClient exportJobs={serialized} />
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
