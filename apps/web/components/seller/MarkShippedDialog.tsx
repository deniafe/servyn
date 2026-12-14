"use client";
import * as React from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { z } from "zod";
import { ApiErrorBodySchema } from "@servyn/shared";

const ShipOrderResponseSchema = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true) }),
  z.object({ ok: z.literal(false), error: ApiErrorBodySchema }),
]);

const CARRIERS = [
  "Royal Mail",
  "Evri",
  "DPD",
  "DHL",
  "UPS",
  "FedEx",
  "Other",
] as const;

interface Props {
  orderId: string;
  open: boolean;
  onClose: () => void;
  onSuccess: (carrier: string, trackingNumber: string) => void;
}

export function MarkShippedDialog({ orderId, open, onClose, onSuccess }: Props) {
  const [carrier, setCarrier] = React.useState<string>(CARRIERS[0]);
  const [trackingNumber, setTrackingNumber] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  function handleClose() {
    setCarrier(CARRIERS[0]);
    setTrackingNumber("");
    setError(null);
    onClose();
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!trackingNumber.trim()) {
      setError("Please enter a tracking number.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/seller/orders/${orderId}/ship`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ carrier, trackingNumber: trackingNumber.trim() }),
      });
      const raw: unknown = await res.json();
      const parsed = ShipOrderResponseSchema.safeParse(raw);
      if (!parsed.success || !parsed.data.ok) {
        const msg =
          parsed.success && !parsed.data.ok ? parsed.data.error.message : "Something went wrong.";
        setError(msg);
        return;
      }
      onSuccess(carrier, trackingNumber.trim());
      handleClose();
    } catch {
      setError("Could not mark order as shipped. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) handleClose(); }}>
      <DialogContent className="w-[min(480px,94vw)] rounded-lg border border-line bg-surface p-6 shadow-modal">
        <DialogHeader>
          <DialogTitle className="font-serif text-[1.1rem] font-semibold text-ink">
            Mark as shipped
          </DialogTitle>
          <DialogDescription className="mt-1 text-[13px] text-mut">
            Enter carrier and tracking details. The customer will be notified.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-4">
          <div>
            <label className="mb-1.5 block text-[12.5px] font-semibold text-ink-2" htmlFor="carrier-select">
              Carrier
            </label>
            <select
              id="carrier-select"
              value={carrier}
              onChange={(e) => setCarrier(e.target.value)}
              className="w-full rounded-md border border-line-2 bg-surface-2 px-3 py-2 text-[13.5px] text-ink focus:border-gold-500 focus:bg-surface focus:outline-none"
            >
              {CARRIERS.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-[12.5px] font-semibold text-ink-2" htmlFor="tracking-num">
              Tracking number <span className="text-blush-d">*</span>
            </label>
            <input
              id="tracking-num"
              type="text"
              value={trackingNumber}
              onChange={(e) => setTrackingNumber(e.target.value)}
              maxLength={100}
              required
              placeholder="e.g. JD123456789GB"
              className="w-full rounded-md border border-line-2 bg-surface-2 px-3 py-2 text-[13.5px] text-ink placeholder:text-mut focus:border-gold-500 focus:bg-surface focus:outline-none"
            />
          </div>
          {error && <p className="text-[13px] text-blush-d">{error}</p>}
          <DialogFooter className="flex gap-3">
            <Button
              type="button"
              variant="outline"
              onClick={handleClose}
              disabled={loading}
              className="rounded-full border border-line-2 bg-surface-2 px-5 py-2.5 text-[13.5px] font-semibold text-ink-2"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={loading}
              className="rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-5 py-2.5 text-[13.5px] font-bold text-gold-ink shadow-gold"
            >
              {loading ? "Saving…" : "Mark as shipped"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
