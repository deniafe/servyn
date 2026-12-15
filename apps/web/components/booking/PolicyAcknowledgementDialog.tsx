"use client";

import * as React from "react";
import Link from "next/link";
import { Dialog } from "radix-ui";

export interface PolicyAcknowledgementDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAcknowledge: () => void;
}

/**
 * "Cancellation terms for this booking" acknowledgement (page inventory §4.2).
 * Includes the pinned PolicyVersion v1.0.0 rules (vendor 100% / >48h 100% / 24–48h 50% / <24h 0%)
 * and the UK Consumer Contracts Regulations 2013 14-day cancellation right + express early-start request.
 */
export function PolicyAcknowledgementDialog({
  open,
  onOpenChange,
  onAcknowledge,
}: PolicyAcknowledgementDialogProps) {
  const [checkedPolicy, setCheckedPolicy] = React.useState(false);
  const [checkedEarlyStart, setCheckedEarlyStart] = React.useState(false);
  const [prevOpen, setPrevOpen] = React.useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setCheckedPolicy(false);
      setCheckedEarlyStart(false);
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[195] bg-leaf-950/55 backdrop-blur-xs" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-[200] max-h-[90dvh] w-[min(480px,94vw)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto overscroll-contain rounded-lg border border-line bg-surface p-6 shadow-modal outline-none">
          <Dialog.Title className="font-serif text-[1.25rem] font-semibold leading-tight text-ink">
            Cancellation terms for this booking
          </Dialog.Title>
          <div className="mt-4 space-y-2.5 text-[13.5px] leading-[1.55] text-ink-2">
            <p>
              <span className="font-semibold text-ink">If the vendor cancels,</span> you
              receive a 100% refund.
            </p>
            <p>
              <span className="font-semibold text-ink">If you cancel more than 48 hours</span>{" "}
              before the appointment: 100% refund.
            </p>
            <p>
              <span className="font-semibold text-ink">24–48 hours before:</span> 50% refund.
            </p>
            <p>
              <span className="font-semibold text-ink">Less than 24 hours before:</span> no
              refund. A no-show is not refunded.
            </p>
          </div>

          <div className="mt-4 rounded-md border border-line bg-surface-2 p-3.5 text-[12.5px] leading-[1.55] text-ink-2">
            <p className="font-semibold text-ink">Your 14-day statutory right to cancel</p>
            <p className="mt-1">
              Under the Consumer Contracts Regulations 2013, you normally have 14 days from booking
              confirmation to cancel without giving a reason. Because most appointments take place
              within 14 days, we ask you below to confirm if you want the service to start early.{" "}
              <Link href="/refunds" className="font-semibold text-leaf-700 underline">
                Read full cancellation policy
              </Link>
              .
            </p>
          </div>

          <div className="mt-4 space-y-3">
            <label className="flex cursor-pointer items-start gap-2.5 text-[13px] text-ink-2">
              <input
                type="checkbox"
                checked={checkedPolicy}
                onChange={(e) => setCheckedPolicy(e.target.checked)}
                className="mt-0.5 size-4 shrink-0 accent-leaf-600"
              />
              <span>I understand and accept these cancellation terms.</span>
            </label>
            <label className="flex cursor-pointer items-start gap-2.5 text-[13px] text-ink-2">
              <input
                type="checkbox"
                checked={checkedEarlyStart}
                onChange={(e) => setCheckedEarlyStart(e.target.checked)}
                className="mt-0.5 size-4 shrink-0 accent-leaf-600"
              />
              <span>
                I expressly request this service to start within the 14-day cancellation period and
                understand that once the service is fully provided, my 14-day right to cancel ends.
              </span>
            </label>
          </div>

          <div className="mt-5 flex justify-end gap-3">
            <Dialog.Close className="rounded-full border border-line-2 bg-surface-2 px-5 py-2.5 text-[13.5px] font-medium text-ink-2 active:scale-[0.97]">
              Cancel
            </Dialog.Close>
            <button
              type="button"
              disabled={!checkedPolicy || !checkedEarlyStart}
              onClick={onAcknowledge}
              className="rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-5 py-2.5 text-[13.5px] font-semibold text-gold-ink shadow-gold active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50"
            >
              Accept and continue
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
