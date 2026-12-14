"use client";
import * as React from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { BulkEnquiryDetailResponseSchema, type BulkEnquiryDto } from "@servyn/shared";

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  enquiry: BulkEnquiryDto;
  onDeclined: (enquiry: BulkEnquiryDto) => void;
}

export function DeclineEnquiryDialog({ open, onOpenChange, enquiry, onDeclined }: Props) {
  const [reason, setReason] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch(`/api/v1/seller/enquiries/${enquiry.id}/decline`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: reason.trim() || undefined }),
      });
      const raw: unknown = await res.json();
      const parsed = BulkEnquiryDetailResponseSchema.safeParse(raw);
      if (parsed.success && parsed.data.ok) {
        onDeclined(parsed.data.data.enquiry);
        onOpenChange(false);
        setReason("");
      } else {
        const msg =
          parsed.success && !parsed.data.ok
            ? parsed.data.error.message
            : "Failed to decline enquiry.";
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
      <DialogContent className="max-w-[420px] rounded-xl border border-line bg-surface p-6 shadow-modal">
        <DialogHeader>
          <DialogTitle className="font-serif text-[17px] font-semibold text-ink">
            Decline enquiry
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-4">
          <p className="text-[13.5px] text-mut">
            The customer will be notified that their enquiry for{" "}
            <span className="font-semibold text-ink">{enquiry.productTitle}</span> was
            declined.
          </p>

          <div>
            <label
              htmlFor="decline-reason"
              className="mb-1.5 block text-[13px] font-semibold text-ink"
            >
              Reason{" "}
              <span className="font-normal text-mut">(optional, max 300 chars)</span>
            </label>
            <textarea
              id="decline-reason"
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={300}
              placeholder="e.g. We can't fulfil this quantity at this time."
              className="w-full resize-none rounded-md border border-line-2 bg-surface-2 px-3 py-2 text-[13px] text-ink placeholder:text-mut focus:border-gold-500 focus:outline-none"
            />
            <p className="mt-1 text-right text-[11px] text-mut">{reason.length}/300</p>
          </div>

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
              className="rounded-full bg-blush px-5 py-2 text-[13px] font-bold text-danger disabled:opacity-60"
            >
              {loading ? "Declining…" : "Decline enquiry"}
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
