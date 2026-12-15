"use client";

import * as React from "react";
import { Dialog } from "radix-ui";
import { Lock } from "lucide-react";

export interface AddressValue {
  line1: string;
  city: string;
  postcode: string;
}

export interface AddressDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initial?: AddressValue | null;
  vendorName: string;
  onSave: (value: AddressValue) => void;
}

/**
 * Address entry with the privacy note (page inventory §4.2): shared with the
 * vendor only once the booking is accepted, never public.
 */
export function AddressDialog({
  open,
  onOpenChange,
  initial,
  vendorName,
  onSave,
}: AddressDialogProps) {
  const [line1, setLine1] = React.useState(initial?.line1 ?? "");
  const [city, setCity] = React.useState(initial?.city ?? "");
  const [postcode, setPostcode] = React.useState(initial?.postcode ?? "");
  const [error, setError] = React.useState<string | null>(null);
  const [prevOpen, setPrevOpen] = React.useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setLine1(initial?.line1 ?? "");
      setCity(initial?.city ?? "");
      setPostcode(initial?.postcode ?? "");
      setError(null);
    }
  }

  function handleSave() {
    if (line1.trim().length < 3 || city.trim().length < 2) {
      setError("Enter the first line of the address and a city.");
      return;
    }
    if (!/^[A-Za-z0-9][A-Za-z0-9\s]*[A-Za-z0-9]$/.test(postcode.trim())) {
      setError("Enter a valid UK postcode.");
      return;
    }
    onSave({ line1: line1.trim(), city: city.trim(), postcode: postcode.trim().toUpperCase() });
    onOpenChange(false);
  }

  const inputClass =
    "w-full rounded-sm border border-line-2 bg-surface-2 px-3 py-2.5 text-[14px] text-ink outline-none focus:border-gold-500 focus:bg-surface";

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[195] bg-leaf-950/55 backdrop-blur-xs" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-[200] w-[min(460px,94vw)] -translate-x-1/2 -translate-y-1/2 rounded-lg border border-line bg-surface p-6 shadow-modal outline-none">
          <Dialog.Title className="font-serif text-[1.25rem] font-semibold leading-tight text-ink">
            Where should the service take place?
          </Dialog.Title>
          <div className="mt-2 flex items-start gap-2 rounded-md border border-gold-300 bg-gold-50 p-3">
            <Lock className="mt-0.5 size-3.5 shrink-0 text-gold-600" aria-hidden />
            <p className="text-[12.5px] leading-[1.5] text-ink-2">
              Your address is only shared with {vendorName} once your booking is
              accepted — never shown publicly.
            </p>
          </div>
          <div className="mt-4 space-y-3">
            <div>
              <label htmlFor="addr-line1" className="text-[12.5px] font-semibold text-ink-2">
                Address line 1
              </label>
              <input
                id="addr-line1"
                value={line1}
                onChange={(e) => setLine1(e.target.value)}
                className={`mt-1 ${inputClass}`}
                placeholder="12 Millbank Terrace"
                autoComplete="street-address"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="addr-city" className="text-[12.5px] font-semibold text-ink-2">
                  City
                </label>
                <input
                  id="addr-city"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className={`mt-1 ${inputClass}`}
                  placeholder="Manchester"
                />
              </div>
              <div>
                <label htmlFor="addr-postcode" className="text-[12.5px] font-semibold text-ink-2">
                  Postcode
                </label>
                <input
                  id="addr-postcode"
                  value={postcode}
                  onChange={(e) => setPostcode(e.target.value)}
                  className={`mt-1 ${inputClass}`}
                  placeholder="M1 2AB"
                  autoComplete="postal-code"
                />
              </div>
            </div>
            {error ? (
              <p className="rounded-md border border-danger/30 bg-blush px-3 py-2 text-[12.5px] text-blush-d">
                {error}
              </p>
            ) : null}
          </div>
          <div className="mt-5 flex justify-end gap-3">
            <Dialog.Close className="rounded-full border border-line-2 bg-surface-2 px-5 py-2.5 text-[13.5px] font-medium text-ink-2 active:scale-[0.97]">
              Cancel
            </Dialog.Close>
            <button
              type="button"
              onClick={handleSave}
              className="rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-5 py-2.5 text-[13.5px] font-semibold text-gold-ink shadow-gold active:scale-[0.97]"
            >
              Save address
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
