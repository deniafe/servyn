"use client";

import * as React from "react";

export interface WizardAddOn {
  readonly id: string;
  readonly name: string;
  readonly description?: string;
  readonly priceMinor: number;
}

export interface SelectedAddOnState {
  readonly id: string;
  readonly name: string;
  readonly priceMinor: number;
  readonly quantity: number;
}

export interface AddOnsStepProps {
  addOns: ReadonlyArray<WizardAddOn>;
  selected: ReadonlyArray<SelectedAddOnState>;
  onChange: (selected: Array<SelectedAddOnState>) => void;
}

function pence(minor: number): string {
  return minor === 0 ? "Included" : `£${(minor / 100).toFixed(2)}`;
}

/** Step 1: service summary + add-on selection with quantity steppers. */
export function AddOnsStep({ addOns, selected, onChange }: AddOnsStepProps) {
  function toggle(addOn: WizardAddOn) {
    const existing = selected.find((s) => s.id === addOn.id);
    if (existing) {
      onChange(selected.filter((s) => s.id !== addOn.id).map((s) => ({ ...s })));
    } else {
      onChange([
        ...selected.map((s) => ({ ...s })),
        { id: addOn.id, name: addOn.name, priceMinor: addOn.priceMinor, quantity: 1 },
      ]);
    }
  }

  function setQuantity(addOnId: string, quantity: number) {
    onChange(
      selected
        .map((s) => (s.id === addOnId ? { ...s, quantity } : { ...s }))
        .filter((s) => s.quantity > 0),
    );
  }

  if (addOns.length === 0) {
    return (
      <p className="text-[13.5px] text-mut">
        This service has no optional add-ons. Continue to pick a time.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      {addOns.map((addOn) => {
        const isSelected = selected.some((s) => s.id === addOn.id);
        const current = selected.find((s) => s.id === addOn.id);
        return (
          <div
            key={addOn.id}
            className={`flex items-start gap-3 rounded-md border p-3.5 ${
              isSelected ? "border-gold-500 bg-gold-50" : "border-line bg-surface"
            }`}
          >
            <input
              type="checkbox"
              checked={isSelected}
              onChange={() => toggle(addOn)}
              aria-label={addOn.name}
              className="mt-1 size-4 accent-leaf-600"
            />
            <div className="min-w-0 flex-1">
              <p className="text-[14px] font-semibold text-ink">{addOn.name}</p>
              {addOn.description ? (
                <p className="mt-0.5 text-[12.5px] leading-[1.45] text-mut">
                  {addOn.description}
                </p>
              ) : null}
              {isSelected ? (
                <div className="mt-2 flex items-center gap-2">
                  <button
                    type="button"
                    aria-label={`Decrease quantity of ${addOn.name}`}
                    onClick={() => setQuantity(addOn.id, (current?.quantity ?? 1) - 1)}
                    className="size-7 rounded-full border border-line-2 bg-surface-2 text-[14px] font-semibold text-ink-2 active:scale-[0.97]"
                  >
                    −
                  </button>
                  <span className="w-6 text-center text-[13px] font-semibold text-ink">
                    {current?.quantity ?? 1}
                  </span>
                  <button
                    type="button"
                    aria-label={`Increase quantity of ${addOn.name}`}
                    onClick={() => setQuantity(addOn.id, (current?.quantity ?? 1) + 1)}
                    className="size-7 rounded-full border border-line-2 bg-surface-2 text-[14px] font-semibold text-ink-2 active:scale-[0.97]"
                  >
                    +
                  </button>
                  <span className="text-[12px] text-mut">quantity</span>
                </div>
              ) : null}
            </div>
            <span className="rounded-[8px] bg-mint px-2.5 py-1 text-[12px] font-semibold text-mint-d">
              {pence(addOn.priceMinor)}
            </span>
          </div>
        );
      })}
    </div>
  );
}
