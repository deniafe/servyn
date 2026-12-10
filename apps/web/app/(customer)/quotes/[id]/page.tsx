import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAuth } from "@/lib/auth";
import { loadQuoteForCustomer } from "@/lib/booking-data";
import { QuoteDetailClient } from "@/components/booking/QuoteDetailClient";

export const metadata: Metadata = {
  title: "Quote details — Servyn",
  robots: { index: false, follow: false },
};

function pence(minor: number): string {
  return `£${(minor / 100).toFixed(2)}`;
}

async function QuoteDetailContent({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireAuth();
  const { id } = await params;

  const row = await loadQuoteForCustomer(id, session.identity.user.id as string);
  if (!row) notFound();

  const { quote, vendorName, vendorSlug } = row;
  const lines = quote.quoteLines ?? [];

  return (
    <div className="mx-auto max-w-[760px] space-y-6">
      <div>
        <Link href="/quotes" className="text-[13px] font-medium text-leaf-700 hover:underline">
          ← Back to my quotes
        </Link>
        <h1 className="mt-2 font-serif text-[1.75rem] font-semibold leading-tight text-ink">
          Quote from{" "}
          <Link href={`/services/${encodeURIComponent(vendorSlug)}`} className="hover:underline">
            {vendorName}
          </Link>
        </h1>
        <p className="mt-1 text-[13.5px] text-mut">
          Status: <span className="font-semibold capitalize text-ink">{quote.state}</span>
        </p>
      </div>

      <div className="rounded-lg border border-line bg-surface p-5 shadow-soft">
        <h2 className="font-serif text-[1.05rem] font-semibold text-ink">Your request</h2>
        <p className="mt-2 text-[14px] leading-[1.6] text-ink-2">{quote.request.description}</p>
        <div className="mt-3 flex flex-wrap gap-4 text-[12.5px] text-mut">
          {quote.request.preferredDates && quote.request.preferredDates.length > 0 && (
            <span>Preferred dates: {quote.request.preferredDates.join(", ")}</span>
          )}
          {quote.request.guestCount && <span>Guests: {quote.request.guestCount}</span>}
          {quote.request.budget !== undefined && (
            <span>Budget: {pence(quote.request.budget)}</span>
          )}
        </div>
      </div>

      {lines.length > 0 && (
        <div className="rounded-lg border border-line bg-surface p-5 shadow-soft">
          <h2 className="font-serif text-[1.05rem] font-semibold text-ink">Itemised quote</h2>
          <ul className="mt-3 divide-y divide-line text-[14px]">
            {lines.map((line, i) => (
              <li key={`${line.description}-${i}`} className="flex justify-between py-2.5">
                <span className="text-ink-2">{line.description}</span>
                <span className="font-medium text-ink">{pence(line.amountMinor)}</span>
              </li>
            ))}
          </ul>
          {quote.total && (
            <div className="mt-3 flex justify-between border-t border-line pt-3 font-semibold text-ink">
              <span>Total</span>
              <span className="font-serif text-[1.2rem]">{pence(quote.total.amountMinor)}</span>
            </div>
          )}
        </div>
      )}

      <QuoteDetailClient
        quoteId={quote.id as string}
        canAccept={quote.state === "quoted" && quote.total !== null}
        bookingId={quote.bookingId ? (quote.bookingId as string) : null}
      />
    </div>
  );
}

export default function CustomerQuoteDetailPage(props: { params: Promise<{ id: string }> }) {
  return (
    <Suspense
      fallback={<div className="mx-auto h-72 max-w-[760px] animate-pulse rounded-lg bg-surface" />}
    >
      <QuoteDetailContent params={props.params} />
    </Suspense>
  );
}
