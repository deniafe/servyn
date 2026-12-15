"use client";

import * as React from "react";
import { Dialog } from "radix-ui";
import { CreditCard } from "lucide-react";

export interface PaymentFailedDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  message: string;
  onRetry: () => void;
}

/** Payment failed / 3D-Secure challenge state (page inventory §4.2). */
export function PaymentFailedDialog({
  open,
  onOpenChange,
  message,
  onRetry,
}: PaymentFailedDialogProps) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[195] bg-leaf-950/55 backdrop-blur-xs" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-[200] w-[min(420px,94vw)] -translate-x-1/2 -translate-y-1/2 rounded-lg border border-line bg-surface p-6 shadow-modal outline-none">
          <CreditCard className="size-6 text-blush-d" aria-hidden />
          <Dialog.Title className="mt-3 font-serif text-[1.25rem] font-semibold leading-tight text-ink">
            Payment could not be completed
          </Dialog.Title>
          <p className="mt-2 text-[13.5px] leading-[1.55] text-ink-2">{message}</p>
          <p className="mt-2 text-[12.5px] leading-[1.5] text-mut">
            Your booking is saved and awaiting payment — you can retry now or pay
            later from the booking page.
          </p>
          <div className="mt-5 flex justify-end gap-3">
            <Dialog.Close className="rounded-full border border-line-2 bg-surface-2 px-5 py-2.5 text-[13.5px] font-medium text-ink-2 active:scale-[0.97]">
              Pay later
            </Dialog.Close>
            <button
              type="button"
              onClick={() => {
                onOpenChange(false);
                onRetry();
              }}
              className="rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-5 py-2.5 text-[13.5px] font-semibold text-gold-ink shadow-gold active:scale-[0.97]"
            >
              Try again
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
