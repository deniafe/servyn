import "server-only";
import { Suspense } from "react";
import Link from "next/link";
import { getDb } from "@servyn/db";
import { createSafeguardingService } from "@servyn/domain-identity";
import { AdminSafetyClient } from "@/components/admin/AdminSafetyClient";
import { requireAdminPermission } from "@/lib/auth";
import { AdminForbiddenCard } from "@/components/admin/AdminForbiddenCard";
import type { Metadata } from "next";
import type { SafeguardingReportDto } from "@servyn/shared";

export const metadata: Metadata = {
  robots: "noindex",
  title: "Safeguarding reports — Admin | Servyn",
};

const STATE_LABELS: Record<SafeguardingReportDto["state"], string> = {
  open: "Open",
  under_review: "Under review",
  resolved: "Resolved",
  closed: "Closed",
};

async function AdminSafetyContent({ state }: { state?: string }) {
  const gate = await requireAdminPermission("admin.safety.manage");
  if (!gate.allowed) return <AdminForbiddenCard />;

  const db = getDb();
  const service = createSafeguardingService(db);
  const validState = ["open", "under_review", "resolved", "closed"].includes(state ?? "")
    ? (state as SafeguardingReportDto["state"])
    : undefined;

  const reports = await service.listForAdmin(validState ? { state: validState } : undefined);

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-[1.6rem] font-semibold text-ink">
            Safeguarding reports
          </h1>
          <p className="mt-0.5 text-[13px] text-mut">
            Childcare incident and safeguarding concern reports from customers and vendors.
          </p>
        </div>
        <Link
          href="/admin"
          className="text-[13px] font-medium text-leaf-700 hover:text-leaf-900"
        >
          ← Admin console
        </Link>
      </div>

      {/* State filter pills */}
      <div className="mb-5 flex flex-wrap gap-2">
        {[undefined, "open", "under_review", "resolved", "closed"].map((s) => (
          <Link
            key={s ?? "all"}
            href={s ? `/admin/safety?state=${s}` : "/admin/safety"}
            className={`rounded-full px-3 py-1 text-[12px] font-semibold transition-colors ${
              validState === s
                ? "bg-leaf-900 text-cream"
                : "border border-line-2 bg-surface-2 text-ink-2 hover:bg-surface"
            }`}
          >
            {s ? STATE_LABELS[s as SafeguardingReportDto["state"]] : "All"}
          </Link>
        ))}
      </div>

      <AdminSafetyClient
        reports={reports}
        activeStateLabel={validState ? STATE_LABELS[validState] : undefined}
      />
    </div>
  );
}

export default function AdminSafetyPage({
  searchParams,
}: {
  searchParams: Promise<{ state?: string }>;
}) {
  return (
    <Suspense fallback={<div className="h-48 rounded-lg bg-surface" />}>
      <AsyncAdminSafetyContent searchParams={searchParams} />
    </Suspense>
  );
}

async function AsyncAdminSafetyContent({
  searchParams,
}: {
  searchParams: Promise<{ state?: string }>;
}) {
  const { state } = await searchParams;
  return <AdminSafetyContent state={state} />;
}
