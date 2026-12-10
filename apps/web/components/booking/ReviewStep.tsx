"use client";

import * as React from "react";
import { Receipt } from "lucide-react";

export interface ReviewStepProps {
  serviceTitle: string;
  vendorName: string;
  scheduledLabel: string;
  addressLabel: string | null;
  addOnLabels: ReadonlyArray<string>;
  totalMinor: number;
  feeMinor: number;
  feeLabel: string;
  onOpenBreakdown: () => void;
}

function pence(minor: number): string {
  return `£${(minor / 100).toFixed(2)}`;
}

/** Step 4: review summary + breakdown entry point. */
export function ReviewStep({
  serviceTitle,
  vendorName,
  scheduledLabel,
  addressLabel,
  addOnLabels,
  totalMinor,
  feeMinor,
  feeLabel,
  onOpenBreakdown,
}: ReviewStepProps) {
  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-line bg-surface p-5 shadow-soft">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-gold-600">
          {vendorName}
        </p>
        <p className="mt-1 font-serif text-[1.3rem] font-semibold leading-tight text-ink">
          {serviceTitle}
        </p>
        <dl className="mt-4 space-y-2 text-[13.5px]">
          <div className="flex justify-between gap-4">
            <dt className="text-mut">When</dt>
            <dd className="text-right font-medium text-ink">{scheduledLabel}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-mut">Where</dt>
            <dd className="text-right font-medium text-ink">
              {addressLabel ?? "Address to be confirmed"}
            </dd>
          </div>
          {addOnLabels.length > 0 ? (
            <div className="flex justify-between gap-4">
              <dt className="text-mut">Add-ons</dt>
              <dd className="text-right font-medium text-ink">{addOnLabels.join(", ")}</dd>
            </div>
          ) : null}
          <div className="flex justify-between gap-4">
            <dt className="text-mut">{feeLabel}</dt>
            <dd className="text-right font-medium text-ink">{pence(feeMinor)}</dd>
          </div>
        </dl>
      </div>

      <button
        type="button"
        onClick={onOpenBreakdown}
        className="flex w-full items-center justify-center gap-2 rounded-full border border-line-2 bg-surface-2 px-5 py-2.5 text-[13.5px] font-medium text-ink-2 active:scale-[0.97]"
      >
        <Receipt className="size-4" aria-hidden />
        See full price breakdown
      </button>

      <div className="flex items-baseline justify-between rounded-md bg-leaf-900 p-4">
        <span className="text-[13px] font-semibold text-cream">Total</span>
        <span className="font-serif text-[1.4rem] font-semibold text-gold-300">
          {pence(totalMinor)}
        </span>
      </div>
    </div>
  );
}
