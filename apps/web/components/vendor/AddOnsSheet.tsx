"use client";

import * as React from "react";
import { Plus, Trash2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import type { ServiceAddOnDto } from "@servyn/shared";

interface AddOnsSheetProps {
  addOns: ServiceAddOnDto[];
  onChange: (next: ServiceAddOnDto[]) => void;
}

export function AddOnsSheet({ addOns, onChange }: AddOnsSheetProps) {
  const [open, setOpen] = React.useState(false);
  const [name, setName] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [priceGBP, setPriceGBP] = React.useState("10.00");
  const [optional, setOptional] = React.useState(true);
  const [formError, setFormError] = React.useState<string | null>(null);

  function handleAdd() {
    const trimmed = name.trim();
    if (!trimmed) {
      setFormError("Please enter an add-on name.");
      return;
    }
    const parsedPrice = Number.parseFloat(priceGBP);
    const priceMinor = Number.isFinite(parsedPrice)
      ? Math.max(0, Math.round(parsedPrice * 100))
      : 0;
    if (addOns.length >= 10) {
      setFormError("Maximum 10 add-ons per service.");
      return;
    }

    const nextItem: ServiceAddOnDto = {
      id: `addon-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      name: trimmed.slice(0, 60),
      description: description.trim() ? description.trim().slice(0, 200) : undefined,
      priceMinor,
      optional,
    };

    onChange([...addOns, nextItem]);
    setName("");
    setDescription("");
    setPriceGBP("10.00");
    setOptional(true);
    setFormError(null);
  }

  function handleRemove(id: string) {
    onChange(addOns.filter((item) => item.id !== id));
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button
          type="button"
          className="inline-flex items-center gap-2 rounded-full border border-line-2 bg-surface-2 px-4 py-2 text-[13px] font-semibold text-ink-2 transition-colors hover:border-gold-500 hover:text-ink"
        >
          <Plus className="size-3.5 text-gold-600" strokeWidth={2} aria-hidden="true" />
          <span>Manage add-ons ({addOns.length})</span>
        </button>
      </DialogTrigger>
      <DialogContent className="fixed inset-y-0 right-0 left-auto top-0 h-full w-[min(430px,94vw)] translate-x-0 translate-y-0 rounded-none rounded-l-lg border-l border-line bg-surface p-6 shadow-drawer flex flex-col">
        <DialogHeader>
          <DialogTitle className="font-serif text-[20px] font-semibold text-ink">
            Service add-ons
          </DialogTitle>
          <DialogDescription className="text-[13.5px] leading-[1.55] text-ink-2">
            Offer optional extras customers can include with this service (up to 10).
          </DialogDescription>
        </DialogHeader>

        <div className="mt-4 flex-1 space-y-5 overflow-y-auto pr-1">
          {/* Existing add-ons */}
          {addOns.length > 0 ? (
            <ul className="space-y-2">
              {addOns.map((item) => (
                <li
                  key={item.id}
                  className="flex items-start justify-between gap-3 rounded-md border border-line bg-surface-2 p-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="truncate text-[13.5px] font-semibold text-ink">{item.name}</p>
                      <span className="rounded-full bg-mint px-2 py-0.5 text-[10.5px] font-bold text-mint-d">
                        £{(item.priceMinor / 100).toFixed(2)}
                      </span>
                    </div>
                    {item.description && (
                      <p className="mt-0.5 text-[12px] text-mut">{item.description}</p>
                    )}
                    <p className="mt-1 text-[11px] text-mut">
                      {item.optional ? "Optional for customer" : "Included / required"}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemove(item.id)}
                    aria-label={`Remove ${item.name}`}
                    className="rounded-md p-1.5 text-mut transition-colors hover:bg-blush hover:text-blush-d"
                  >
                    <Trash2 className="size-4" strokeWidth={1.75} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-md border border-dashed border-line-2 bg-surface-2 px-4 py-6 text-center text-[13px] text-mut">
              No add-ons yet. Add optional extras below.
            </p>
          )}

          {/* Add new add-on */}
          <div className="space-y-3 rounded-md border border-line bg-surface-2 p-4">
            <p className="text-[12px] font-bold uppercase tracking-[0.12em] text-gold-600">
              New add-on
            </p>
            <div className="space-y-1">
              <label htmlFor="addon-name" className="block text-[12.5px] font-semibold text-ink-2">
                Name
              </label>
              <input
                id="addon-name"
                type="text"
                maxLength={60}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Wash & blow-dry"
                className="w-full rounded-md border-[1.5px] border-line-2 bg-surface px-3 py-2 text-[13.5px] text-ink placeholder:text-mut focus:border-gold-500 focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="addon-desc" className="block text-[12.5px] font-semibold text-ink-2">
                Description (optional)
              </label>
              <input
                id="addon-desc"
                type="text"
                maxLength={200}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Short note for customers"
                className="w-full rounded-md border-[1.5px] border-line-2 bg-surface px-3 py-2 text-[13.5px] text-ink placeholder:text-mut focus:border-gold-500 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 items-end gap-3">
              <div className="space-y-1">
                <label
                  htmlFor="addon-price"
                  className="block text-[12.5px] font-semibold text-ink-2"
                >
                  Extra price (£)
                </label>
                <input
                  id="addon-price"
                  type="number"
                  min="0"
                  max="50000"
                  step="0.01"
                  value={priceGBP}
                  onChange={(e) => setPriceGBP(e.target.value)}
                  className="w-full rounded-md border-[1.5px] border-line-2 bg-surface px-3 py-2 text-[13.5px] text-ink focus:border-gold-500 focus:outline-none"
                />
              </div>

              <label className="flex cursor-pointer items-center gap-2 pb-2 text-[12.5px] font-medium text-ink-2">
                <input
                  type="checkbox"
                  checked={optional}
                  onChange={(e) => setOptional(e.target.checked)}
                  className="size-4 accent-leaf-600"
                />
                <span>Optional</span>
              </label>
            </div>

            {formError && (
              <p
                role="alert"
                className="rounded-md bg-blush px-3 py-1.5 text-[12.5px] text-blush-d"
              >
                {formError}
              </p>
            )}

            <button
              type="button"
              onClick={handleAdd}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-leaf-800 px-4 py-2 text-[13px] font-semibold text-cream transition-colors hover:bg-leaf-700"
            >
              <Plus className="size-3.5" strokeWidth={2} aria-hidden="true" />
              Add to service
            </button>
          </div>
        </div>

        <DialogFooter className="mt-4 border-t border-line pt-4">
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="w-full rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-5 py-2.5 text-[13.5px] font-semibold text-gold-ink shadow-gold"
          >
            Done
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
