"use client";

import * as React from "react";
import { Popover } from "radix-ui";
import { ShieldCheck } from "lucide-react";

/**
 * "What is protected payment?" explainer (page inventory §4.2).
 * Terminology invariant: "protected payment", never "escrow" (AD-17).
 */
export function ProtectedPaymentPopover() {
  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <button
          type="button"
          className="inline-flex items-center gap-1.5 rounded-full border border-line-2 bg-surface-2 px-3 py-1.5 text-[12.5px] font-medium text-ink-2 transition hover:border-gold-500"
        >
          <ShieldCheck className="size-3.5 text-leaf-700" aria-hidden />
          What is protected payment?
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          sideOffset={8}
          align="start"
          className="w-80 rounded-lg border border-line bg-surface p-4 shadow-soft outline-none"
        >
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-gold-600">
            Protected payment
          </p>
          <p className="mt-2 text-[13px] leading-[1.55] text-ink-2">
            Your money is held by Servyn after you pay and is only released to the
            vendor once the service is complete (or automatically 48 hours after,
            unless you report a problem). If the vendor cancels, you are refunded
            in full.
          </p>
          <p className="mt-2 text-[12px] leading-[1.5] text-mut">
            Protected payment is not a bank account or deposit account; funds are held via our
            payment processor until release.
          </p>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
