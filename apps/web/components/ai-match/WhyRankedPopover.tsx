"use client";

import { ChevronDown, ShieldCheck } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

export interface WhyRankedPopoverProps {
  reason: string;
  score: number;
  rank: number;
}

export function WhyRankedPopover({ reason, score, rank }: WhyRankedPopoverProps) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="mt-3 flex w-full cursor-pointer items-center justify-between gap-3 rounded-md border border-line bg-surface-2 px-3.5 py-2.5 text-left transition-colors hover:border-gold-300"
        >
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-mut">
              Why this match
            </p>
            <p className="mt-0.5 flex items-center gap-1.5 text-xs font-medium text-leaf-700">
              <ShieldCheck className="size-3.5 shrink-0 text-gold-600" aria-hidden="true" />
              <span className="truncate">{reason}</span>
            </p>
          </div>
          <ChevronDown className="size-4 shrink-0 text-mut" aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-80 rounded-lg border border-line bg-surface p-4 text-xs text-ink-2 shadow-soft"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-gold-600">
            Ranked #{rank} · {Math.round(score)}% match
          </span>
        </div>
        <p className="mt-2 text-sm font-medium text-leaf-700">{reason}</p>
        <p className="mt-2 text-[11px] text-mut">
          Grounded in public listing data only.
        </p>
      </PopoverContent>
    </Popover>
  );
}
