import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { requireAuth } from "@/lib/auth";
import { listCustomerQuotes } from "@/lib/booking-data";

export const metadata: Metadata = {
  title: "My quotes — Servyn",
  robots: { index: false, follow: false },
};

function pillClass(state: string): string {
  switch (state) {
    case "quoted":
      return "bg-gold-50 text-gold-700";
    case "accepted":
      return "bg-mint text-mint-d";
    case "declined":
      return "bg-blush text-blush-d";
    default:
      return "bg-surface-2 text-ink-2";
  }
}

function pence(minor: number): string {
  return `£${(minor / 100).toFixed(2)}`;
}

async function QuotesContent() {
  const session = await requireAuth();
  const rows = await listCustomerQuotes(session.identity.user.id as string);

  return (
    <div className="mx-auto max-w-[860px]">
      <div className="mb-7 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-gold-600">
            Customer account
          </p>
          <h1 className="mt-1.5 font-serif text-[clamp(1.5rem,2.5vw,2rem)] font-semibold leading-[1.15] tracking-[-0.02em] text-ink">
            My quotes
          </h1>
        </div>
        <Link
          href="/bookings"
          className="rounded-full border border-line-2 bg-surface px-4 py-2 text-[13px] font-medium text-ink-2 hover:border-leaf-500 hover:text-ink"
        >
          My bookings
        </Link>
      </div>

      {rows.length === 0 ? (
        <div className="rounded-lg border border-dashed border-line-2 bg-surface px-8 py-14 text-center shadow-soft">
          <p className="font-serif text-[17px] font-semibold text-ink">No quote requests yet</p>
          <p className="mt-1.5 text-[13.5px] text-mut">
            Services priced by bespoke quote let you request a tailored estimate before booking.
          </p>
          <Link
            href="/services"
            className="mt-5 inline-flex rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-5 py-2.5 text-[13.5px] font-semibold text-gold-ink shadow-gold"
          >
            Browse services
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {rows.map(({ quote, vendorName }) => (
            <Link
              key={quote.id as string}
              href={`/quotes/${encodeURIComponent(quote.id as string)}`}
              className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-line bg-surface p-5 shadow-soft transition-colors hover:border-leaf-500"
            >
              <div className="min-w-48 flex-1">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="font-serif text-[1.05rem] font-semibold text-ink">
                    {vendorName}
                  </h2>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold capitalize ${pillClass(
                      quote.state,
                    )}`}
                  >
                    {quote.state}
                  </span>
                </div>
                <p className="mt-1 line-clamp-2 text-[13px] text-ink-2">
                  {quote.request.description}
                </p>
              </div>
              <div className="text-right">
                <p className="font-serif text-[1.1rem] font-semibold text-ink">
                  {quote.total ? pence(quote.total.amountMinor) : "Pending"}
                </p>
                <p className="text-[12px] font-medium text-leaf-700">Review quote →</p>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export default function CustomerQuotesPage() {
  return (
    <Suspense
      fallback={<div className="mx-auto h-64 max-w-[860px] animate-pulse rounded-lg bg-surface" />}
    >
      <QuotesContent />
    </Suspense>
  );
}
