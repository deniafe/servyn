"use client";

import * as React from "react";
import { Dialog } from "radix-ui";

export interface CancellationConfirmedDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  status: string;
  refundMinor: number;
}

function pence(minor: number): string {
  return `£${(minor / 100).toFixed(2)}`;
}

export function CancellationConfirmedDialog({
  open,
  onOpenChange,
  status,
  refundMinor,
}: CancellationConfirmedDialogProps) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[195] bg-leaf-950/55 backdrop-blur-xs" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-[200] w-[min(440px,94vw)] -translate-x-1/2 -translate-y-1/2 rounded-lg border border-line bg-surface p-6 shadow-modal outline-none">
          <Dialog.Title className="font-serif text-[1.25rem] font-semibold leading-tight text-ink">
            Booking cancelled
          </Dialog.Title>
          <p className="mt-2.5 text-[13.5px] leading-[1.6] text-ink-2">
            {refundMinor > 0 ? (
              <>
                Status is now <span className="font-semibold text-ink">{status}</span>. A refund of{" "}
                <span className="font-semibold text-ink">{pence(refundMinor)}</span> has been
                recorded under the booking&apos;s cancellation policy.
              </>
            ) : (
              <>
                This booking has been cancelled. No refund applies under the pinned cancellation
                policy (or no payment had been captured yet).
              </>
            )}
          </p>
          <div className="mt-5 flex justify-end">
            <Dialog.Close className="rounded-full bg-leaf-800 px-5 py-2.5 text-[13.5px] font-semibold text-cream hover:bg-leaf-700 active:scale-[0.97]">
              Done
            </Dialog.Close>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
