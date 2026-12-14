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

export function RequestReturnDialog({ orderId, open, onClose, onSuccess }: Props) {
  const [reason, setReason] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  function handleClose() {
    setReason("");
    setError(null);
    onClose();
  }

  const charCount = reason.length;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (reason.trim().length < 10) {
      setError("Please explain why you want to return this item (at least 10 characters).");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/orders/${orderId}/return`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: reason.trim() }),
      });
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
      setError("Could not submit return request. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) handleClose(); }}>
      <DialogContent className="w-[min(480px,94vw)] rounded-lg border border-line bg-surface p-6 shadow-modal">
        <DialogHeader>
          <DialogTitle className="font-serif text-[1.1rem] font-semibold text-ink">
            Request a return
          </DialogTitle>
          <DialogDescription className="mt-1 text-[13px] text-mut">
            The seller will review your return request. If approved, your refund will be processed
            within 5–10 business days.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-4">
          <div>
            <label className="mb-1.5 block text-[12.5px] font-semibold text-ink-2" htmlFor="return-reason">
              Reason for return <span className="text-blush-d">*</span>
            </label>
            <textarea
              id="return-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={1000}
              rows={4}
              required
              placeholder="Please describe the issue with your order…"
              className="w-full resize-none rounded-md border border-line-2 bg-surface-2 px-3 py-2 text-[13.5px] text-ink placeholder:text-mut focus:border-gold-500 focus:bg-surface focus:outline-none"
            />
            {charCount > 850 && (
              <p className="mt-1 text-right text-[11px] text-mut">{charCount}/1000</p>
            )}
          </div>
          <div className="rounded-md border border-gold-300 bg-gold-50 p-3 text-[12.5px] text-ink-2">
            <strong className="text-leaf-700">What happens next:</strong> The seller will review
            your request and either approve or decline it. If approved, your refund will be
            processed within 5–10 business days.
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
              {loading ? "Submitting…" : "Submit return request"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
