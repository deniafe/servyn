"use client";

import * as React from "react";
import { MapPin, Plus, Settings2 } from "lucide-react";
import { AddressDialog, type AddressValue } from "./AddressDialog";
import { EventExtrasDialog, type EventExtrasValue } from "./EventExtrasDialog";

export interface DetailsValue {
  address: AddressValue | null;
  notes: string;
  extras: EventExtrasValue;
}

export interface DetailsStepProps {
  value: DetailsValue;
  onChange: (value: DetailsValue) => void;
  vendorName: string;
  depositMinor: number | null;
}

/** Step 3: address (privacy-noted), notes, event extras. */
export function DetailsStep({ value, onChange, vendorName, depositMinor }: DetailsStepProps) {
  const [addressOpen, setAddressOpen] = React.useState(false);
  const [extrasOpen, setExtrasOpen] = React.useState(false);

  return (
    <div className="space-y-4">
      <button
        type="button"
        onClick={() => setAddressOpen(true)}
        className={`flex w-full items-center gap-3 rounded-md border p-3.5 text-left ${
          value.address ? "border-leaf-200 bg-leaf-50" : "border-line-2 bg-surface-2"
        }`}
      >
        <MapPin className="size-4 shrink-0 text-leaf-700" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block text-[13.5px] font-semibold text-ink">
            {value.address
              ? `${value.address.line1}, ${value.address.city} ${value.address.postcode}`
              : "Add the service address"}
          </span>
          <span className="block text-[12px] text-mut">
            Only shared with {vendorName} once your booking is accepted.
          </span>
        </span>
        <Plus className="size-4 text-mut" aria-hidden />
      </button>

      <div>
        <label htmlFor="booking-notes" className="text-[12.5px] font-semibold text-ink-2">
          Notes for the vendor (optional)
        </label>
        <textarea
          id="booking-notes"
          rows={3}
          maxLength={2000}
          value={value.notes}
          onChange={(e) => onChange({ ...value, notes: e.target.value })}
          className="mt-1 w-full rounded-sm border border-line-2 bg-surface-2 px-3 py-2.5 text-[14px] text-ink outline-none focus:border-gold-500 focus:bg-surface"
          placeholder="Anything the vendor should know — hair type, occasion, access details…"
        />
      </div>

      <button
        type="button"
        onClick={() => setExtrasOpen(true)}
        className="flex w-full items-center gap-3 rounded-md border border-line-2 bg-surface-2 p-3.5 text-left"
      >
        <Settings2 className="size-4 shrink-0 text-ink-2" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block text-[13.5px] font-semibold text-ink">Event details</span>
          <span className="block text-[12px] text-mut">
            {value.extras.guestCount
              ? `${value.extras.guestCount} guests · ${value.extras.deliveryOption === "delivery" ? "delivery" : "collection"}`
              : "Delivery or collection, set-up times, guests"}
          </span>
        </span>
        <Plus className="size-4 text-mut" aria-hidden />
      </button>

      <AddressDialog
        open={addressOpen}
        onOpenChange={setAddressOpen}
        initial={value.address}
        vendorName={vendorName}
        onSave={(address) => onChange({ ...value, address })}
      />
      <EventExtrasDialog
        open={extrasOpen}
        onOpenChange={setExtrasOpen}
        initial={value.extras}
        depositMinor={depositMinor}
        onSave={(extras) => onChange({ ...value, extras })}
      />
    </div>
  );
}
