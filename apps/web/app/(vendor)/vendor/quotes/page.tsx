import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { listVendorQuotes } from "@/lib/booking-data";
import { VendorQuotesClient, type VendorQuoteItem } from "@/components/vendor/VendorQuotesClient";

export const metadata: Metadata = {
  title: "Quote requests — Servyn Vendor",
  robots: { index: false, follow: false },
};

async function VendorQuotesContent() {
  const gate = await requireRole("vendor", {
    requireMfa: false,
    returnTo: "/vendor/quotes",
  });
  if (!gate.allowed || !gate.session.identity.vendorProfile) return null;

  const rows = await listVendorQuotes(gate.session.identity.vendorProfile.id as string);
  const items: VendorQuoteItem[] = rows.map(({ quote, customerName }) => ({
    id: quote.id as string,
    state: quote.state,
    customerName,
    description: quote.request.description,
    preferredDates: quote.request.preferredDates ?? [],
    guestCount: quote.request.guestCount ?? null,
    budgetMinor: quote.request.budget ?? null,
    totalMinor: quote.total ? quote.total.amountMinor : null,
  }));

  return (
    <div className="mx-auto max-w-[860px]">
      <div className="mb-7 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-gold-600">
            Vendor dashboard
          </p>
          <h1 className="mt-1.5 font-serif text-[clamp(1.5rem,2.5vw,2rem)] font-semibold leading-[1.15] tracking-[-0.02em] text-ink">
            Quote requests
          </h1>
          <p className="mt-1.5 text-[14px] text-mut">
            Send itemised quotes to customers or decline requests you cannot take on.
          </p>
        </div>
        <Link
          href="/vendor/requests"
          className="rounded-full border border-line-2 bg-surface px-4 py-2 text-[13px] font-medium text-ink-2 hover:border-leaf-500 hover:text-ink"
        >
          Booking requests
        </Link>
      </div>

      <VendorQuotesClient items={items} />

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

export default function VendorQuotesPage() {
  return (
    <Suspense
      fallback={<div className="mx-auto h-64 max-w-[860px] animate-pulse rounded-lg bg-surface" />}
    >
      <VendorQuotesContent />
    </Suspense>
  );
}
