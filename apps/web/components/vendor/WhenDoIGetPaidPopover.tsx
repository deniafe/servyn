"use client";

import { HelpCircle } from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

export function WhenDoIGetPaidPopover() {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-line-2 bg-surface-2 px-3 py-1.5 text-[13px] font-medium text-ink-2 hover:border-leaf-500 hover:bg-leaf-50"
        >
          <HelpCircle className="size-4 text-leaf-600" aria-hidden="true" />
          When do I get paid?
        </button>
      </PopoverTrigger>
      <PopoverContent
        side="top"
        align="start"
        sideOffset={8}
        className="w-80 rounded-lg border border-line bg-surface p-4 shadow-soft"
      >
        <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.12em] text-gold-600">
          Protected payments
        </p>
        <p className="text-[13.5px] leading-relaxed text-ink-2">
          Once your customer confirms the service is complete — or 48 hours after you mark it
          complete with no dispute open — Servyn releases your payment.
        </p>
        <p className="mt-2 text-[13.5px] leading-relaxed text-ink-2">
          Payouts reach your bank account on Stripe&apos;s standard schedule (usually 2–7 business
          days depending on your account settings).
        </p>
      </PopoverContent>
    </Popover>
  );
}
