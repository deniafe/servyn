"use client";

import * as React from "react";
import { Dialog } from "radix-ui";

export interface PolicyAcknowledgementDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAcknowledge: () => void;
}

/**
 * "Cancellation terms for this booking" acknowledgement (page inventory §4.2).
 * The percentages are the pinned PolicyVersion v1.0.0 rules the booking will
 * record (vendor 100% / >48h 100% / 24–48h 50% / <24h 0%).
 */
export function PolicyAcknowledgementDialog({
  open,
  onOpenChange,
  onAcknowledge,
}: PolicyAcknowledgementDialogProps) {
  const [checked, setChecked] = React.useState(false);
  const [prevOpen, setPrevOpen] = React.useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) setChecked(false);
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-leaf-950/55 backdrop-blur-xs" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[min(460px,94vw)] -translate-x-1/2 -translate-y-1/2 rounded-lg border border-line bg-surface p-6 shadow-modal outline-none">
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
          <label className="mt-5 flex cursor-pointer items-start gap-2.5 text-[13px] text-ink-2">
            <input
              type="checkbox"
              checked={checked}
              onChange={(e) => setChecked(e.target.checked)}
              className="mt-0.5 size-4 accent-leaf-600"
            />
            I understand and accept these cancellation terms.
          </label>
          <div className="mt-5 flex justify-end gap-3">
            <Dialog.Close className="rounded-full border border-line-2 bg-surface-2 px-5 py-2.5 text-[13.5px] font-medium text-ink-2 active:scale-[0.97]">
              Cancel
            </Dialog.Close>
            <button
              type="button"
              disabled={!checked}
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
