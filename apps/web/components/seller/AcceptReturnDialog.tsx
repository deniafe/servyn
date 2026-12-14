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
  returnReason: string | null;
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export function AcceptReturnDialog({ orderId, returnReason, open, onClose, onSuccess }: Props) {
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
      const res = await fetch(`/api/v1/seller/orders/${orderId}/return-accept`, { method: "POST" });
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
      setError("Could not process the return. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) handleClose(); }}>
      <DialogContent className="w-[min(480px,94vw)] rounded-lg border border-line bg-surface p-6 shadow-modal">
        <DialogHeader>
          <DialogTitle className="font-serif text-[1.1rem] font-semibold text-ink">
            Accept return
          </DialogTitle>
          <DialogDescription className="mt-1 text-[13px] text-mut">
            Accept this return and issue a full refund to the customer?
          </DialogDescription>
        </DialogHeader>
        {returnReason && (
          <div className="mt-4 rounded-md border border-line bg-surface-2 p-3 text-[13px]">
            <p className="mb-1 text-[11.5px] font-semibold uppercase tracking-[0.1em] text-mut">
              Customer&apos;s reason
            </p>
            <p className="text-ink-2">{returnReason}</p>
          </div>
        )}
        {error && <p className="mt-3 text-[13px] text-blush-d">{error}</p>}
        <DialogFooter className="mt-5 flex gap-3">
          <Button
            type="button"
            variant="outline"
            onClick={handleClose}
            disabled={loading}
            className="rounded-full border border-line-2 bg-surface-2 px-5 py-2.5 text-[13.5px] font-semibold text-ink-2"
          >
            Decline instead
          </Button>
          <Button
            type="button"
            onClick={handleConfirm}
            disabled={loading}
            className="rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-5 py-2.5 text-[13.5px] font-bold text-gold-ink shadow-gold"
          >
            {loading ? "Processing…" : "Accept & refund"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
