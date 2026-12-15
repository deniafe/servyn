"use client";

import * as React from "react";
import { Dialog } from "radix-ui";

export interface EventExtrasValue {
  deliveryOption: "delivery" | "collection";
  setUpPackDown: string;
  guestCount: string;
}

export interface EventExtrasDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initial: EventExtrasValue;
  depositMinor: number | null;
  onSave: (value: EventExtrasValue) => void;
}

function formatPence(minor: number): string {
  return `£${(minor / 100).toFixed(2)}`;
}

/**
 * Event-booking extras (page inventory §4.2): delivery vs collection,
 * set-up/pack-down, deposit line.
 */
export function EventExtrasDialog({
  open,
  onOpenChange,
  initial,
  depositMinor,
  onSave,
}: EventExtrasDialogProps) {
  const [value, setValue] = React.useState(initial);
  const [prevOpen, setPrevOpen] = React.useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) setValue(initial);
  }

  const selectClass =
    "w-full rounded-sm border border-line-2 bg-surface-2 px-3 py-2.5 text-[14px] text-ink outline-none focus:border-gold-500";

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[195] bg-leaf-950/55 backdrop-blur-xs" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-[200] w-[min(480px,94vw)] -translate-x-1/2 -translate-y-1/2 rounded-lg border border-line bg-surface p-6 shadow-modal outline-none">
          <Dialog.Title className="font-serif text-[1.25rem] font-semibold leading-tight text-ink">
            Event details
          </Dialog.Title>
          <div className="mt-4 space-y-4">
            <div className="flex gap-2">
              {(["delivery", "collection"] as const).map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setValue((v) => ({ ...v, deliveryOption: opt }))}
                  className={`flex-1 rounded-md border px-3 py-2.5 text-[13px] font-medium capitalize ${
                    value.deliveryOption === opt
                      ? "border-gold-500 bg-gold-50 text-ink"
                      : "border-line bg-surface text-ink-2"
                  }`}
                >
                  {opt === "delivery" ? "Delivery to venue" : "I'll collect"}
                </button>
              ))}
            </div>
            <div>
              <label htmlFor="extras-setup" className="text-[12.5px] font-semibold text-ink-2">
                Set-up / pack-down times
              </label>
              <input
                id="extras-setup"
                value={value.setUpPackDown}
                onChange={(e) => setValue((v) => ({ ...v, setUpPackDown: e.target.value }))}
                className={`mt-1 ${selectClass}`}
                placeholder="e.g. set-up from 4pm, pack-down by 10pm"
              />
            </div>
            <div>
              <label htmlFor="extras-guests" className="text-[12.5px] font-semibold text-ink-2">
                Guests (if relevant)
              </label>
              <input
                id="extras-guests"
                type="number"
                min={1}
                value={value.guestCount}
                onChange={(e) => setValue((v) => ({ ...v, guestCount: e.target.value }))}
                className={`mt-1 ${selectClass}`}
                placeholder="50"
              />
            </div>
            {depositMinor !== null && depositMinor > 0 ? (
              <p className="rounded-md border border-gold-300 bg-gold-50 px-3 py-2 text-[12.5px] text-ink-2">
                <span className="font-semibold text-ink">Refundable deposit:</span>{" "}
                {formatPence(depositMinor)} — held with your protected payment and
                returned after the event.
              </p>
            ) : null}
          </div>
          <div className="mt-5 flex justify-end gap-3">
            <Dialog.Close className="rounded-full border border-line-2 bg-surface-2 px-5 py-2.5 text-[13.5px] font-medium text-ink-2 active:scale-[0.97]">
              Cancel
            </Dialog.Close>
            <button
              type="button"
              onClick={() => {
                onSave(value);
                onOpenChange(false);
              }}
              className="rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-5 py-2.5 text-[13.5px] font-semibold text-gold-ink shadow-gold active:scale-[0.97]"
            >
              Save details
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
