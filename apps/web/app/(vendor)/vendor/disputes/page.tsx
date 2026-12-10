import { Suspense } from "react";
import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { getDb } from "@servyn/db";
import { asVendorId } from "@servyn/core";
import { createDisputesRepository } from "@servyn/domain-disputes";
import { VendorDisputesClient } from "@/components/dispute/VendorDisputesClient";
import { redirect } from "next/navigation";

export const metadata: Metadata = {
  title: "Disputes — Servyn Vendor",
  robots: { index: false, follow: false },
};

async function VendorDisputesContent() {
  const gate = await requireRole("vendor", { requireMfa: true, returnTo: "/vendor/disputes" });
  if (!gate.allowed) redirect("/sign-in");

  const vendorId = gate.session.identity.vendorProfile?.id as string;
  const db = getDb();
  const repo = createDisputesRepository(db);
  const disputes = await repo.findDisputesByVendorId(asVendorId(vendorId));

  return (
    <div className="mx-auto max-w-[820px] space-y-6">
      <div>
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-gold-600">
          Vendor dashboard
        </p>
        <h1 className="mt-1 font-serif text-[clamp(1.5rem,2.5vw,2rem)] font-semibold leading-tight text-ink">
          Disputes
        </h1>
        <p className="mt-1 text-[13.5px] text-ink-2">
          Complaints raised by customers on your bookings.
        </p>
      </div>
      <VendorDisputesClient disputes={disputes} />
    </div>
  );
}

export default function VendorDisputesPage() {
  return (
    <Suspense fallback={<div className="mx-auto h-64 max-w-[820px] animate-pulse rounded-lg bg-surface" />}>
      <VendorDisputesContent />
    </Suspense>
  );
}
