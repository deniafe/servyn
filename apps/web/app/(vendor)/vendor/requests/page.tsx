import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { listVendorRequests } from "@/lib/booking-data";
import {
  VendorRequestsClient,
  type VendorRequestItem,
} from "@/components/vendor/VendorRequestsClient";

export const metadata: Metadata = {
  title: "Booking requests — Servyn Vendor",
  robots: { index: false, follow: false },
};

async function VendorRequestsContent() {
  const gate = await requireRole("vendor", {
    requireMfa: false,
    returnTo: "/vendor/requests",
  });
  if (!gate.allowed || !gate.session.identity.vendorProfile) return null;

  const rows = await listVendorRequests(gate.session.identity.vendorProfile.id as string);
  const items: VendorRequestItem[] = rows.map((r) => ({
    id: r.booking.id as string,
    status: r.booking.status,
    scheduledAtIso: r.booking.scheduledAt.toISOString(),
    durationMinutes: r.booking.durationMinutes,
    grossMinor: r.booking.grossPrice.amountMinor,
    vendorShareMinor: r.booking.vendorShare.amountMinor,
    customerName: r.customerName,
    serviceTitle: r.serviceTitle,
    notes: r.booking.eventDetails?.notes ?? null,
    outstandingRescheduleProposal: r.outstandingRescheduleProposal,
    proposalFromCustomer: r.proposalFromCustomer,
    paymentState: r.paymentState,
    autoReleaseAtIso: r.autoReleaseAtIso,
  }));

  return (
    <div className="mx-auto max-w-[860px]">
      <div className="mb-7 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-gold-600">
            Vendor dashboard
          </p>
          <h1 className="mt-1.5 font-serif text-[clamp(1.5rem,2.5vw,2rem)] font-semibold leading-[1.15] tracking-[-0.02em] text-ink">
            Booking requests
          </h1>
          <p className="mt-1.5 text-[14px] text-mut">
            Review incoming requests and manage confirmed appointments.
          </p>
        </div>
        <Link
          href="/vendor/quotes"
          className="rounded-full border border-line-2 bg-surface px-4 py-2 text-[13px] font-medium text-ink-2 hover:border-leaf-500 hover:text-ink"
        >
          Quote requests
        </Link>
      </div>

      <VendorRequestsClient items={items} />

      <div className="mt-8">
        <Link
          href="/vendor"
          className="text-[13.5px] font-medium text-leaf-700 transition-colors hover:text-leaf-900"
        >
          ← Back to dashboard
        </Link>
      </div>
    </div>
  );
}

export default function VendorRequestsPage() {
  return (
    <Suspense
      fallback={<div className="mx-auto h-64 max-w-[860px] animate-pulse rounded-lg bg-surface" />}
    >
      <VendorRequestsContent />
    </Suspense>
  );
}
