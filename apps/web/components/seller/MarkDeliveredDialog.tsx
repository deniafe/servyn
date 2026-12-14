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
import { OrderActionResponseSchema } from "@servyn/shared";

interface Props {
  orderId: string;
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export function MarkDeliveredDialog({ orderId, open, onClose, onSuccess }: Props) {
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  function handleClose() {
    setError(null);
    onClose();
  }

  async function handleConfirm() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/seller/orders/${orderId}/deliver`, { method: "POST" });
      const raw: unknown = await res.json();
      const parsed = OrderActionResponseSchema.safeParse(raw);
      if (!parsed.success || !parsed.data.ok) {
        const msg =
          parsed.success && !parsed.data.ok ? parsed.data.error.message : "Something went wrong.";
        setError(msg);
        return;
      }
      onSuccess();
      handleClose();
    } catch {
      setError("Could not mark order as delivered. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) handleClose(); }}>
      <DialogContent className="w-[min(420px,94vw)] rounded-lg border border-line bg-surface p-6 shadow-modal">
        <DialogHeader>
          <DialogTitle className="font-serif text-[1.1rem] font-semibold text-ink">
            Mark as delivered
          </DialogTitle>
          <DialogDescription className="mt-1 text-[13px] text-mut">
            Mark this order as delivered? The customer will be notified.
          </DialogDescription>
        </DialogHeader>
        {error && <p className="mt-3 text-[13px] text-blush-d">{error}</p>}
        <DialogFooter className="mt-5 flex gap-3">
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
            type="button"
            onClick={handleConfirm}
            disabled={loading}
            className="rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-5 py-2.5 text-[13.5px] font-bold text-gold-ink shadow-gold"
          >
            {loading ? "Saving…" : "Mark as delivered"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
