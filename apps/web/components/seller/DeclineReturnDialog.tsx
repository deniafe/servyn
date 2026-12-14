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

export function DeclineReturnDialog({ orderId, open, onClose, onSuccess }: Props) {
  const [declineReason, setDeclineReason] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  function handleClose() {
    setDeclineReason("");
    setError(null);
    onClose();
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (declineReason.trim().length < 10) {
      setError("Please provide a reason (at least 10 characters).");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/seller/orders/${orderId}/return-decline`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ declineReason: declineReason.trim() }),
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
      setError("Could not decline the return. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) handleClose(); }}>
      <DialogContent className="w-[min(480px,94vw)] rounded-lg border border-line bg-surface p-6 shadow-modal">
        <DialogHeader>
          <DialogTitle className="font-serif text-[1.1rem] font-semibold text-ink">
            Decline return request
          </DialogTitle>
          <DialogDescription className="mt-1 text-[13px] text-mut">
            Provide a reason for declining this return request. The customer will be notified.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-4">
          <div>
            <label className="mb-1.5 block text-[12.5px] font-semibold text-ink-2" htmlFor="decline-reason">
              Decline reason <span className="text-blush-d">*</span>
            </label>
            <textarea
              id="decline-reason"
              value={declineReason}
              onChange={(e) => setDeclineReason(e.target.value)}
              maxLength={500}
              rows={4}
              required
              placeholder="Explain why you are declining this return request…"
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
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={loading}
              className="rounded-full border border-blush-d bg-surface px-5 py-2.5 text-[13.5px] font-semibold text-blush-d hover:bg-blush"
            >
              {loading ? "Sending…" : "Decline return"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
