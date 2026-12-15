"use client";

import * as React from "react";
import { Popover } from "radix-ui";
import { HelpCircle } from "lucide-react";

/**
 * U15 (page inventory §12.2.1): "What happens after 48 hours?" explainer.
 * Legal-reviewed tone: "protected payment", never "escrow"; states plainly
 * what is held, what the vendor receives, and how to report a problem.
 */
export function WhatHappensAfter48hPopover() {
  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <button
          type="button"
          className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-butter-d underline decoration-gold-300 underline-offset-2 transition-colors hover:text-gold-ink"
        >
          <HelpCircle className="size-3.5" aria-hidden="true" />
          What happens after 48 hours?
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          sideOffset={6}
          align="start"
          className="z-[210] w-72 rounded-lg border border-line bg-surface p-4 text-[12.5px] leading-[1.55] text-ink-2 shadow-modal outline-none"
        >
          <p className="font-semibold text-ink">The 48-hour confirmation window</p>
          <p className="mt-1.5">
            Your protected payment is held safely while you check everything was satisfactory.
            If you confirm, the vendor is paid straight away.
          </p>
          <p className="mt-1.5">
            If you do nothing, the payment is released to the vendor automatically 48 hours
            after they marked the service complete.
          </p>
          <p className="mt-1.5">
            Reporting a problem pauses the payment — nothing is released while we look into it.
          </p>
          <Popover.Arrow className="fill-surface" />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
