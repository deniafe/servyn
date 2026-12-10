"use client";

import Link from "next/link";
import { HelpCircle } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

export function WhatSentPopover() {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label="What is sent to the AI provider?"
          className="inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full border border-line-2 bg-surface-2 text-mut transition-colors hover:border-gold-500 hover:text-ink"
        >
          <HelpCircle className="size-4" aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="w-80 rounded-lg border border-line bg-surface p-4 text-xs text-ink-2 shadow-soft"
      >
        <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-gold-600">
          What is sent to AI
        </p>
        <p className="mt-1.5 leading-relaxed">
          Your query text + public listing fields (title, category, area, price). No personal
          details or payment data.
        </p>
        <Link
          href="/ai-match/how-it-works"
          className="mt-2.5 inline-block font-semibold text-leaf-700 underline hover:text-leaf-800"
        >
          How AI Match works →
        </Link>
      </PopoverContent>
    </Popover>
  );
}
