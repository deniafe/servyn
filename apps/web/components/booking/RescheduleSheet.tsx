"use client";

import * as React from "react";
import { Dialog } from "radix-ui";
import { X } from "lucide-react";
import { DateTimeSlotPicker } from "./DateTimeSlotPicker";
import { bookingAction } from "@/app/(customer)/bookings/actions";

export interface RescheduleSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  bookingId: string;
  serviceId: string;
}

export function RescheduleSheet({
  open,
  onOpenChange,
  bookingId,
  serviceId,
}: RescheduleSheetProps) {
  const [slot, setSlot] = React.useState<string | null>(null);
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const [prevOpen, setPrevOpen] = React.useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setSlot(null);
      setError(null);
    }
  }

  async function handlePropose() {
    if (!slot) return;
    setPending(true);
    setError(null);
    const res = await bookingAction(bookingId, {
      action: "reschedule_propose",
      proposedAt: slot,
    });
    setPending(false);
    if (!res.ok) {
      setError(res.error.message);
      return;
    }
    onOpenChange(false);
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-200 bg-leaf-950/55 backdrop-blur-xs" />
        <Dialog.Content className="fixed inset-y-0 right-0 z-200 flex w-[min(460px,94vw)] flex-col rounded-l-lg border-l border-line bg-surface p-6 shadow-drawer focus:outline-none">
          <div className="flex items-start justify-between gap-3">
            <div>
              <Dialog.Title className="font-serif text-[1.25rem] font-semibold leading-tight text-ink">
                Propose a new time
              </Dialog.Title>
              <p className="mt-1 text-[13px] text-mut">
                Your booking stays as-is until the vendor confirms the new slot.
              </p>
            </div>
            <Dialog.Close
              aria-label="Close"
              className="rounded-full p-1.5 text-mut hover:bg-surface-2 hover:text-ink"
            >
              <X className="size-4" />
            </Dialog.Close>
          </div>

          <div className="mt-5 flex-1 overflow-y-auto pr-1">
            <DateTimeSlotPicker serviceId={serviceId} selected={slot} onSelect={setSlot} />
          </div>

          {error && <p className="mt-3 text-[13px] text-blush-d">{error}</p>}

          <div className="mt-5 flex justify-end gap-3 border-t border-line pt-4">
            <Dialog.Close className="rounded-full border border-line-2 bg-surface-2 px-5 py-2.5 text-[13.5px] font-medium text-ink-2 active:scale-[0.97]">
              Cancel
            </Dialog.Close>
            <button
              type="button"
              disabled={!slot || pending}
              onClick={handlePropose}
              className="rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-5 py-2.5 text-[13.5px] font-semibold text-gold-ink shadow-gold active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {pending ? "Sending…" : "Send proposal"}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
