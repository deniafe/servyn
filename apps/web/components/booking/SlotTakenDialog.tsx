"use client";

import * as React from "react";
import { Dialog } from "radix-ui";
import { CalendarClock } from "lucide-react";

export interface SlotTakenDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Returns the wizard to the date/time step. */
  onPickAnother: () => void;
}

/** "Slot just taken — pick another" (page inventory §4.2). */
export function SlotTakenDialog({ open, onOpenChange, onPickAnother }: SlotTakenDialogProps) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[195] bg-leaf-950/55 backdrop-blur-xs" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-[200] w-[min(420px,94vw)] -translate-x-1/2 -translate-y-1/2 rounded-lg border border-line bg-surface p-6 shadow-modal outline-none">
          <CalendarClock className="size-6 text-gold-600" aria-hidden />
          <Dialog.Title className="mt-3 font-serif text-[1.25rem] font-semibold leading-tight text-ink">
            That slot has just been taken
          </Dialog.Title>
          <p className="mt-2 text-[13.5px] leading-[1.55] text-ink-2">
            Someone else booked this time a moment before you. Pick another slot —
            the vendor&apos;s live availability is shown below.
          </p>
          <div className="mt-5 flex justify-end">
            <button
              type="button"
              onClick={() => {
                onOpenChange(false);
                onPickAnother();
              }}
              className="rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-5 py-2.5 text-[13.5px] font-semibold text-gold-ink shadow-gold active:scale-[0.97]"
            >
              Pick another time
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
