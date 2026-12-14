"use client";

import * as React from "react";
import { X, Plus, Trash2 } from "lucide-react";
import { Dialog } from "radix-ui";
import type { ProductBulkOptions } from "@servyn/shared";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  value: ProductBulkOptions;
  onChange: (tiers: ProductBulkOptions) => void;
}

interface TierDraft {
  minQty: string;
  priceGBP: string;
  label: string;
}

function tiersToDrafts(tiers: ProductBulkOptions): TierDraft[] {
  return tiers.map((t) => ({
    minQty: String(t.minQty),
    priceGBP: (t.priceMinor / 100).toFixed(2),
    label: t.label ?? "",
  }));
}

function draftsToTiers(drafts: TierDraft[]): ProductBulkOptions {
  return drafts
    .map((d) => ({
      minQty: parseInt(d.minQty, 10) || 0,
      priceMinor: Math.round((parseFloat(d.priceGBP) || 0) * 100),
      label: d.label.trim() || undefined,
    }))
    .filter((t) => t.minQty > 0 && t.priceMinor > 0);
}

export function BulkTiersSheet({ open, onOpenChange, value, onChange }: Props) {
  const [drafts, setDrafts] = React.useState<TierDraft[]>(() => tiersToDrafts(value));

  function addTier() {
    if (drafts.length >= 5) return;
    setDrafts((prev) => [...prev, { minQty: "", priceGBP: "", label: "" }]);
  }

  function removeTier(idx: number) {
    setDrafts((prev) => prev.filter((_, i) => i !== idx));
  }

  function updateTier(idx: number, field: keyof TierDraft, val: string) {
    setDrafts((prev) => prev.map((d, i) => (i === idx ? { ...d, [field]: val } : d)));
  }

  function handleSave() {
    onChange(draftsToTiers(drafts));
    onOpenChange(false);
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-leaf-950/55 backdrop-blur-xs" />
        <Dialog.Content className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col bg-surface shadow-drawer focus:outline-none">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-line px-5 py-4">
            <div>
              <Dialog.Title className="font-serif text-lg font-semibold text-ink">
                Bulk pricing tiers
              </Dialog.Title>
              <Dialog.Description className="mt-0.5 text-xs text-mut">
                Set wholesale price breaks. Up to 5 tiers.
              </Dialog.Description>
            </div>
            <Dialog.Close className="flex size-8 cursor-pointer items-center justify-center rounded-full border border-line text-mut hover:border-line-2 hover:text-ink">
              <X className="size-4" aria-hidden="true" />
              <span className="sr-only">Close</span>
            </Dialog.Close>
          </div>

          {/* Body */}
          <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
            {drafts.map((draft, idx) => (
              <div
                key={idx}
                className="rounded-lg border border-line bg-surface-2 p-4"
              >
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-semibold text-ink-2">Tier {idx + 1}</span>
                  <button
                    type="button"
                    onClick={() => removeTier(idx)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-line px-2 py-1 text-[11px] font-semibold text-mut hover:border-danger hover:text-danger"
                    aria-label={`Remove tier ${idx + 1}`}
                  >
                    <Trash2 className="size-3" />
                    Remove
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="block text-[11px] font-semibold text-ink-2">Min qty</label>
                    <input
                      type="number"
                      min={1}
                      value={draft.minQty}
                      onChange={(e) => updateTier(idx, "minQty", e.target.value)}
                      placeholder="10"
                      className="w-full rounded-sm border border-line-2 bg-surface px-3 py-2 text-sm text-ink focus:border-gold-500 focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[11px] font-semibold text-ink-2">Price (£)</label>
                    <input
                      type="number"
                      min={0.01}
                      step={0.01}
                      value={draft.priceGBP}
                      onChange={(e) => updateTier(idx, "priceGBP", e.target.value)}
                      placeholder="8.50"
                      className="w-full rounded-sm border border-line-2 bg-surface px-3 py-2 text-sm text-ink focus:border-gold-500 focus:outline-none"
                    />
                  </div>
                </div>
                <div className="mt-2 space-y-1">
                  <label className="block text-[11px] font-semibold text-ink-2">
                    Label (optional)
                  </label>
                  <input
                    type="text"
                    maxLength={60}
                    value={draft.label}
                    onChange={(e) => updateTier(idx, "label", e.target.value)}
                    placeholder="Wholesale (10+)"
                    className="w-full rounded-sm border border-line-2 bg-surface px-3 py-2 text-sm text-ink focus:border-gold-500 focus:outline-none"
                  />
                </div>
              </div>
            ))}

            {drafts.length < 5 && (
              <button
                type="button"
                onClick={addTier}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-line-2 bg-surface py-3 text-sm font-semibold text-mut transition-colors hover:border-leaf-400 hover:text-leaf-700"
              >
                <Plus className="size-4" />
                Add tier
              </button>
            )}
          </div>

          {/* Footer */}
          <div className="border-t border-line px-5 py-4">
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => onOpenChange(false)}
                className="flex-1 cursor-pointer rounded-full border border-line-2 px-4 py-2.5 text-sm font-semibold text-ink-2 hover:border-leaf-500 hover:bg-leaf-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSave}
                className="flex-1 cursor-pointer rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-4 py-2.5 text-sm font-semibold text-gold-ink shadow-gold hover:brightness-105"
              >
                Save tiers
              </button>
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
