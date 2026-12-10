"use client";

import * as React from "react";
import { QuoteBuilderSheet } from "./QuoteBuilderSheet";

export interface VendorQuoteItem {
  readonly id: string;
  readonly state: string;
  readonly customerName: string;
  readonly description: string;
  readonly preferredDates: string[];
  readonly guestCount: number | null;
  readonly budgetMinor: number | null;
  readonly totalMinor: number | null;
}

function pence(minor: number): string {
  return `£${(minor / 100).toFixed(2)}`;
}

export function VendorQuotesClient({ items }: { items: ReadonlyArray<VendorQuoteItem> }) {
  const [active, setActive] = React.useState<VendorQuoteItem | null>(null);

  if (items.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-line-2 bg-surface px-8 py-14 text-center shadow-soft">
        <p className="font-serif text-[17px] font-semibold text-ink">No quote requests yet</p>
        <p className="mt-1.5 text-[13.5px] text-mut">
          When customers request a bespoke quote on your services, they will appear here.
        </p>
      </div>
    );
  }

  return (
    <>
      <div className="space-y-3">
        {items.map((item) => (
          <div
            key={item.id}
            className="flex flex-wrap items-start justify-between gap-4 rounded-lg border border-line bg-surface p-5 shadow-soft"
          >
            <div className="min-w-48 flex-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="font-serif text-[1.05rem] font-semibold text-ink">
                  {item.customerName}
                </h2>
                <span className="rounded-full bg-gold-50 px-2.5 py-0.5 text-[11.5px] font-semibold capitalize text-gold-700">
                  {item.state}
                </span>
              </div>
              <p className="mt-1.5 text-[13.5px] leading-[1.55] text-ink-2">{item.description}</p>
              <div className="mt-2 flex flex-wrap gap-3 text-[12.5px] text-mut">
                {item.preferredDates.length > 0 && (
                  <span>Dates: {item.preferredDates.join(", ")}</span>
                )}
                {item.guestCount !== null && <span>Guests: {item.guestCount}</span>}
                {item.budgetMinor !== null && <span>Budget: {pence(item.budgetMinor)}</span>}
                {item.totalMinor !== null && (
                  <span className="font-semibold text-ink">Quoted: {pence(item.totalMinor)}</span>
                )}
              </div>
            </div>

            {item.state === "requested" && (
              <button
                type="button"
                onClick={() => setActive(item)}
                className="rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-4 py-2 text-[13px] font-semibold text-gold-ink shadow-gold"
              >
                Build quote
              </button>
            )}
          </div>
        ))}
      </div>

      {active && (
        <QuoteBuilderSheet
          open={!!active}
          onOpenChange={(v) => {
            if (!v) setActive(null);
          }}
          quoteId={active.id}
          customerName={active.customerName}
          requestDescription={active.description}
        />
      )}
    </>
  );
}
