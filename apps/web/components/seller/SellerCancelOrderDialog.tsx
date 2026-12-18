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
  onSuccess: (result?: { status?: "cancelled" | "refunded"; paymentState?: string }) => void;
}

export function SellerCancelOrderDialog({ orderId, open, onClose, onSuccess }: Props) {
  const [reason, setReason] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  function handleClose() {
    setReason("");
    setError(null);
    onClose();
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/seller/orders/${orderId}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: reason.trim() || undefined }),
      });
      const raw: unknown = await res.json();
      const parsed = OrderActionResponseSchema.safeParse(raw);
      if (!parsed.success || !parsed.data.ok) {
        const msg =
          parsed.success && !parsed.data.ok ? parsed.data.error.message : "Something went wrong.";
        setError(msg);
        return;
      }
      let dataObj: { status?: "cancelled" | "refunded"; paymentState?: string } | undefined;
      if (typeof raw === "object" && raw !== null && "data" in raw && typeof raw.data === "object" && raw.data !== null) {
        const d = raw.data;
        const statusVal = "status" in d && (d.status === "cancelled" || d.status === "refunded") ? d.status : undefined;
        const paymentStateVal = "paymentState" in d && typeof d.paymentState === "string" ? d.paymentState : undefined;
        dataObj = {
          ...(statusVal ? { status: statusVal } : {}),
          ...(paymentStateVal ? { paymentState: paymentStateVal } : {}),
        };
      }
      onSuccess(dataObj);
      handleClose();
    } catch {
      setError("Could not cancel the order. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) handleClose(); }}>
      <DialogContent className="w-[min(480px,94vw)] rounded-lg border border-line bg-surface p-6 shadow-modal">
        <DialogHeader>
          <DialogTitle className="font-serif text-[1.1rem] font-semibold text-ink">
            Cancel order & refund
          </DialogTitle>
          <DialogDescription className="mt-1 text-[13px] text-mut">
            This order will be cancelled and the customer will receive a full refund. This cannot be undone.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-4">
          <div>
            <label className="mb-1.5 block text-[12.5px] font-semibold text-ink-2" htmlFor="seller-cancel-reason">
              Reason (optional)
            </label>
            <textarea
              id="seller-cancel-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={500}
              rows={3}
              placeholder="Let the customer know why…"
              className="w-full resize-none rounded-md border border-line-2 bg-surface-2 px-3 py-2 text-[13.5px] text-ink placeholder:text-mut focus:border-gold-500 focus:bg-surface focus:outline-none"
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
              Keep order
            </Button>
            <Button
              type="submit"
              disabled={loading}
              className="rounded-full border border-blush-d bg-surface px-5 py-2.5 text-[13.5px] font-semibold text-blush-d hover:bg-blush"
            >
              {loading ? "Cancelling…" : "Cancel & refund"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
