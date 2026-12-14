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
import { CheckCircle } from "lucide-react";
import { OrderActionResponseSchema } from "@servyn/shared";

interface Props {
  orderId: string;
  open: boolean;
  onClose: () => void;
}

export function ReportOrderDialog({ orderId, open, onClose }: Props) {
  const [description, setDescription] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [submitted, setSubmitted] = React.useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (description.trim().length < 10) {
      setError("Please provide more detail (at least 10 characters).");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/orders/${orderId}/report`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ description: description.trim() }),
      });
      const raw: unknown = await res.json();
      const parsed = OrderActionResponseSchema.safeParse(raw);
      if (!parsed.success || !parsed.data.ok) {
        const msg =
          parsed.success && !parsed.data.ok ? parsed.data.error.message : "Something went wrong.";
        setError(msg);
        return;
      }
      setSubmitted(true);
    } catch {
      setError("Could not submit your report. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  function handleClose() {
    setSubmitted(false);
    setDescription("");
    setError(null);
    onClose();
  }

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) handleClose(); }}>
      <DialogContent className="w-[min(480px,94vw)] rounded-lg border border-line bg-surface p-6 shadow-modal">
        {submitted ? (
          <div className="flex flex-col items-center py-6 text-center">
            <CheckCircle className="size-10 text-leaf-700" aria-hidden="true" />
            <p className="mt-3 font-serif text-[1.05rem] font-semibold text-ink">
              Report submitted
            </p>
            <p className="mt-1 text-[13px] text-mut">
              Thank you — our team will review your report.
            </p>
            <Button
              onClick={handleClose}
              className="mt-5 rounded-full bg-leaf-800 px-6 py-2.5 text-[13.5px] font-semibold text-cream hover:bg-leaf-700"
            >
              Close
            </Button>
          </div>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle className="font-serif text-[1.1rem] font-semibold text-ink">
                Report a problem
              </DialogTitle>
              <DialogDescription className="mt-1 text-[13px] text-mut">
                Describe the issue with your order and our team will look into it.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-4">
              <div>
                <label className="mb-1.5 block text-[12.5px] font-semibold text-ink-2" htmlFor="report-desc">
                  Description <span className="text-blush-d">*</span>
                </label>
                <textarea
                  id="report-desc"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  maxLength={2000}
                  rows={5}
                  required
                  placeholder="Describe the problem in detail…"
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
                  className="rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-5 py-2.5 text-[13.5px] font-bold text-gold-ink shadow-gold"
                >
                  {loading ? "Sending…" : "Submit report"}
                </Button>
              </DialogFooter>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
