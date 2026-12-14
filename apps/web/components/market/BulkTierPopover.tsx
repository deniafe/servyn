"use client";
import { Info } from "lucide-react";
import type { ProductBulkOptions } from "@servyn/shared";
import { formatPence } from "@/lib/format-pence";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

/**
 * Retail-vs-bulk tier explanation (U24). Reads the same `bulkOptions` data
 * the price math uses — the popover never re-states tier values by hand.
 */
export function BulkTierPopover({ bulkOptions }: { bulkOptions: ProductBulkOptions }) {
  if (bulkOptions.length === 0) return null;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-leaf-700 underline-offset-4 hover:underline"
        >
          <Info className="size-3.5" aria-hidden="true" />
          How bulk pricing works
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 rounded-[18px] border border-line bg-surface p-4 text-ink shadow-modal">
        <p className="text-xs font-bold uppercase tracking-wider text-mut">Bulk tiers</p>
        <ul className="mt-2 space-y-1.5">
          {bulkOptions.map((tier, idx) => (
            <li key={idx} className="flex items-baseline justify-between gap-3 text-[13px] text-ink-2">
              <span>
                {tier.minQty}+ units{tier.label ? ` · ${tier.label}` : ""}
              </span>
              <span className="font-serif font-semibold text-ink tabular-nums">
                {formatPence(tier.priceMinor)}
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-[11.5px] leading-relaxed text-mut">
          Buy at or above a tier&apos;s quantity and every unit is charged at that
          tier&apos;s price. Retail buys always use the single-unit price.
        </p>
      </PopoverContent>
    </Popover>
  );
}
