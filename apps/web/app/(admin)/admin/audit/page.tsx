import "server-only";
import { Suspense } from "react";
import type { Metadata } from "next";
import { requireAdminPermission } from "@/lib/auth";
import { AdminForbiddenCard } from "@/components/admin/AdminForbiddenCard";
import { getDb } from "@servyn/db";
import { createAdminRepository } from "@servyn/domain-admin";
import { AdminAuditLogClient } from "@/components/admin/audit/AdminAuditLogClient";

export const metadata: Metadata = {
  title: "Audit log — Admin",
  robots: { index: false, follow: false },
};

interface Props {
  searchParams: Promise<{
    resourceType?: string;
    actorEmail?: string;
    from?: string;
    to?: string;
    cursor?: string;
  }>;
}

async function AdminAuditContent({ searchParams }: Props) {
  const gate = await requireAdminPermission("admin.audit.read");
  if (!gate.allowed) return <AdminForbiddenCard />;

  const { resourceType, actorEmail, from, to, cursor } = await searchParams;
  const fromMs = from ? Date.parse(`${from}T00:00:00.000Z`) : undefined;
  const toMs = to ? Date.parse(`${to}T23:59:59.999Z`) : undefined;

  const repo = createAdminRepository(getDb());

  const { entries, nextCursor } = await repo.findAuditLogPaginated({
    resourceType: resourceType ?? undefined,
    actorEmail: actorEmail?.trim() || undefined,
    fromMs: fromMs && Number.isFinite(fromMs) ? fromMs : undefined,
    toMs: toMs && Number.isFinite(toMs) ? toMs : undefined,
    cursor: cursor ? parseInt(cursor, 10) : undefined,
    limit: 50,
  });

  const serialized = entries.map((e) => ({
    id: e.id as string,
    actorId: e.actorId as string,
    actorEmail: e.actorEmail ?? null,
    action: e.action,
    resourceType: e.resourceType,
    resourceId: e.resourceId,
    metadata: e.metadata as unknown,
    at: e.at,
  }));

  return (
    <div>
      <div className="mb-7">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-gold-600">
          Admin console
        </p>
        <h1 className="mt-1 font-serif text-[clamp(1.5rem,2.5vw,2rem)] font-semibold text-ink">
          Audit log
        </h1>
        <p className="mt-1 text-[13.5px] text-mut">
          Immutable record of all admin actions and state transitions.
        </p>
      </div>
      <AdminAuditLogClient entries={serialized} nextCursor={nextCursor} />
    </div>
  );
}

export default function AdminAuditPage({ searchParams }: Props) {
  return (
    <Suspense fallback={<div className="h-64 animate-pulse rounded-lg bg-surface" />}>
      <AdminAuditContent searchParams={searchParams} />
    </Suspense>
  );
}
