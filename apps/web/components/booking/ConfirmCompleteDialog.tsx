"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Dialog } from "radix-ui";
import { bookingAction } from "@/app/(customer)/bookings/actions";

export interface ConfirmCompleteDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  bookingId: string;
}

export function ConfirmCompleteDialog({
  open,
  onOpenChange,
  bookingId,
}: ConfirmCompleteDialogProps) {
  const router = useRouter();
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const [prevOpen, setPrevOpen] = React.useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) setError(null);
  }

  async function handleConfirm() {
    setPending(true);
    setError(null);
    const res = await bookingAction(bookingId, { action: "customer_confirm_complete" });
    setPending(false);
    if (!res.ok) {
      setError(res.error.message);
      return;
    }
    onOpenChange(false);
    // The payment release runs post-commit; refresh so the released state shows.
    router.refresh();
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[195] bg-leaf-950/55 backdrop-blur-xs" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-[200] w-[min(440px,94vw)] -translate-x-1/2 -translate-y-1/2 rounded-lg border border-line bg-surface p-6 shadow-modal outline-none">
          <Dialog.Title className="font-serif text-[1.25rem] font-semibold leading-tight text-ink">
            Confirm service complete
          </Dialog.Title>
          <p className="mt-2.5 text-[13.5px] leading-[1.6] text-ink-2">
            Confirm that the service was delivered and everything was satisfactory. This completes
            the booking.
          </p>
          {error && <p className="mt-2.5 text-[13px] text-blush-d">{error}</p>}
          <div className="mt-5 flex justify-end gap-3">
            <Dialog.Close className="rounded-full border border-line-2 bg-surface-2 px-5 py-2.5 text-[13.5px] font-medium text-ink-2 active:scale-[0.97]">
              Not yet
            </Dialog.Close>
            <button
              type="button"
              disabled={pending}
              onClick={handleConfirm}
              className="rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-5 py-2.5 text-[13.5px] font-semibold text-gold-ink shadow-gold active:scale-[0.97] disabled:opacity-50"
            >
              {pending ? "Confirming…" : "Everything was satisfactory"}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
