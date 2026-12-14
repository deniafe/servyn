"use client";
import * as React from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { AddressResponseSchema, type AddressDto } from "@servyn/shared";

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onSaved: (address: AddressDto) => void;
}

export function AddressBookEntryDialog({ open, onOpenChange, onSaved }: Props) {
  const [fields, setFields] = React.useState({
    fullName: "",
    line1: "",
    line2: "",
    city: "",
    postcode: "",
    phone: "",
    saveForFuture: true,
  });
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  function set(field: string, value: string | boolean) {
    setFields((prev) => ({ ...prev, [field]: value }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/v1/addresses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: fields.fullName,
          line1: fields.line1,
          line2: fields.line2 || undefined,
          city: fields.city,
          postcode: fields.postcode.trim().toUpperCase(),
          country: "GB",
          phone: fields.phone || undefined,
          saveForFuture: fields.saveForFuture,
        }),
      });
      const raw: unknown = await res.json();
      const parsed = AddressResponseSchema.safeParse(raw);
      if (parsed.success && parsed.data.ok) {
        onSaved(parsed.data.data.address);
        onOpenChange(false);
        setFields({ fullName: "", line1: "", line2: "", city: "", postcode: "", phone: "", saveForFuture: true });
      } else {
        const msg =
          parsed.success && !parsed.data.ok
            ? parsed.data.error.message
            : "Failed to save address.";
        setError(msg);
      }
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[520px] rounded-xl border border-line bg-surface p-6 shadow-modal">
        <DialogHeader>
          <DialogTitle className="font-serif text-[18px] font-semibold text-ink">
            Add delivery address
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-4">
          <div>
            <Label htmlFor="add-full-name" className="mb-1.5 text-[13px] font-semibold text-ink">
              Full name
            </Label>
            <Input
              id="add-full-name"
              required
              value={fields.fullName}
              onChange={(e) => set("fullName", e.target.value)}
              placeholder="Jane Smith"
              className="bg-surface-2 border-line-2 focus:border-gold-500"
            />
          </div>

          <div>
            <Label htmlFor="add-line1" className="mb-1.5 text-[13px] font-semibold text-ink">
              Address line 1
            </Label>
            <Input
              id="add-line1"
              required
              value={fields.line1}
              onChange={(e) => set("line1", e.target.value)}
              placeholder="10 Example Street"
              className="bg-surface-2 border-line-2 focus:border-gold-500"
            />
          </div>

          <div>
            <Label htmlFor="add-line2" className="mb-1.5 text-[13px] font-semibold text-ink">
              Address line 2{" "}
              <span className="font-normal text-mut">(optional)</span>
            </Label>
            <Input
              id="add-line2"
              value={fields.line2}
              onChange={(e) => set("line2", e.target.value)}
              placeholder="Flat 2, Block B"
              className="bg-surface-2 border-line-2 focus:border-gold-500"
            />
          </div>

          <div className="flex gap-3">
            <div className="flex-1">
              <Label htmlFor="add-city" className="mb-1.5 text-[13px] font-semibold text-ink">
                City
              </Label>
              <Input
                id="add-city"
                required
                value={fields.city}
                onChange={(e) => set("city", e.target.value)}
                placeholder="Manchester"
                className="bg-surface-2 border-line-2 focus:border-gold-500"
              />
            </div>
            <div className="w-[140px]">
              <Label htmlFor="add-postcode" className="mb-1.5 text-[13px] font-semibold text-ink">
                Postcode
              </Label>
              <Input
                id="add-postcode"
                required
                value={fields.postcode}
                onChange={(e) => set("postcode", e.target.value.toUpperCase())}
                placeholder="M1 1AA"
                className="bg-surface-2 border-line-2 focus:border-gold-500"
              />
            </div>
          </div>

          <div>
            <Label htmlFor="add-phone" className="mb-1.5 text-[13px] font-semibold text-ink">
              Phone{" "}
              <span className="font-normal text-mut">(optional)</span>
            </Label>
            <Input
              id="add-phone"
              type="tel"
              value={fields.phone}
              onChange={(e) => set("phone", e.target.value)}
              placeholder="07700 000000"
              className="bg-surface-2 border-line-2 focus:border-gold-500"
            />
          </div>

          <label className="flex cursor-pointer items-center gap-2.5 text-[13px] text-ink">
            <input
              type="checkbox"
              checked={fields.saveForFuture}
              onChange={(e) => set("saveForFuture", e.target.checked)}
              className="accent-leaf-600 size-4 rounded"
            />
            Save for future orders
          </label>

          {error && (
            <p className="rounded-md bg-blush px-3 py-2 text-[13px] text-danger">{error}</p>
          )}

          <div className="flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="rounded-full border border-line-2 px-4 py-2 text-[13px] font-medium text-ink-2 hover:border-leaf-400 hover:text-ink"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-5 py-2 text-[13px] font-bold text-gold-ink shadow-gold disabled:opacity-60"
            >
              {loading ? "Saving…" : "Save address"}
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
