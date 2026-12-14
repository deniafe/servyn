import { Suspense } from "react";
import type { Metadata } from "next";
import { requireAdminPermission } from "@/lib/auth";
import { AdminForbiddenCard } from "@/components/admin/AdminForbiddenCard";
import { getDb } from "@servyn/db";
import { createDisputesRepository } from "@servyn/domain-disputes";
import { AdminDisputeListClient } from "@/components/admin/disputes/AdminDisputeListClient";

export const metadata: Metadata = {
  title: "Dispute console — Servyn Admin",
  robots: { index: false, follow: false },
};

async function AdminDisputesContent() {
  const gate = await requireAdminPermission("admin.disputes.resolve");
  if (!gate.allowed) return <AdminForbiddenCard />;

  const db = getDb();
  const repo = createDisputesRepository(db);
  const rows = await repo.findDisputesForAdmin({ state: "all" });

  const data = rows.map((d) => ({
    id: d.id as string,
    bookingId: d.bookingId as string,
    reason: d.reason,
    state: d.state,
    serviceTitle: d.serviceTitle,
    vendorName: d.vendorName,
    customerName: d.customerName,
    amountMinor: d.amountMinor,
    openedAt: d.openedAt.toISOString(),
    ageHours: 0, // computed client-side from openedAt
    paymentState: d.paymentState,
  }));

  return (
    <div className="mx-auto max-w-[1100px] space-y-6">
      <div>
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-gold-600">
          Admin console
        </p>
        <h1 className="mt-1 font-serif text-[clamp(1.5rem,2.5vw,2rem)] font-semibold leading-tight text-ink">
          Dispute &amp; complaint console
        </h1>
        <p className="mt-1 text-[13.5px] text-ink-2">
          {data.filter((d) => d.state === "open" || d.state === "under_review").length} active ·{" "}
          {data.length} total
        </p>
      </div>
      <AdminDisputeListClient disputes={data} />
    </div>
  );
}

export default function AdminDisputesPage() {
  return (
    <Suspense fallback={<div className="mx-auto h-64 max-w-[1100px] animate-pulse rounded-lg bg-surface" />}>
      <AdminDisputesContent />
    </Suspense>
  );
}
