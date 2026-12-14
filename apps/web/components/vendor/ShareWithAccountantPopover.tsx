"use client";

import { Popover } from 'radix-ui';
import { HelpCircle, X } from "lucide-react";

export function ShareWithAccountantPopover() {
  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <button
          type="button"
          className="inline-flex cursor-pointer items-center gap-1 text-[12px] font-semibold text-leaf-700 hover:underline"
          aria-label="Share with accountant help"
        >
          <HelpCircle className="size-3.5" aria-hidden="true" />
          Share with accountant
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          sideOffset={6}
          className="z-50 w-72 rounded-lg border border-line bg-surface p-4 shadow-soft"
        >
          <div className="flex items-start justify-between gap-2">
            <p className="text-[13px] font-semibold text-ink">Share with your accountant</p>
            <Popover.Close className="rounded-full p-0.5 text-mut hover:text-ink">
              <X className="size-3.5" />
            </Popover.Close>
          </div>
          <p className="mt-2 text-[12.5px] leading-[1.6] text-ink-2">
            These are downloadable records you can share with your accountant. They show your
            earnings, platform fees, and payout history on Servyn.
          </p>
          <p className="mt-2 text-[11.5px] text-mut">
            Servyn Ltd does not provide accounting or tax advice.
          </p>
          <Popover.Arrow className="fill-line" />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

