"use client";

import * as React from "react";
import { Dialog } from "radix-ui";
import { X, Flag } from "lucide-react";

interface ReportReviewDialogProps {
  open: boolean;
  onClose: () => void;
  reviewId: string;
}

const REASONS = [
  { value: "fake", label: "Fake or misleading review" },
  { value: "offensive", label: "Offensive or abusive content" },
  { value: "spam", label: "Spam or promotional content" },
  { value: "irrelevant", label: "Not about this service or booking" },
  { value: "other", label: "Other" },
] as const;

const MAX_DESC = 500;

export function ReportReviewDialog({ open, onClose, reviewId }: ReportReviewDialogProps) {
  const [reason, setReason] = React.useState<string>("");
  const [description, setDescription] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [submitted, setSubmitted] = React.useState(false);

  React.useEffect(() => {
    if (submitted) {
      const t = setTimeout(onClose, 2000);
      return () => clearTimeout(t);
    }
  }, [submitted, onClose]);

  const [prevOpen, setPrevOpen] = React.useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setReason("");
      setDescription("");
      setError(null);
      setSubmitted(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!reason) {
      setError("Please select a reason.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/reviews/${encodeURIComponent(reviewId)}/report`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason, description: description.trim() || undefined }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
        setError(data?.error?.message ?? "Could not submit report. Please try again.");
        return;
      }
      setSubmitted(true);
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={(v) => { if (!v) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-leaf-950/55 backdrop-blur-xs" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[min(480px,94vw)] -translate-x-1/2 -translate-y-1/2 rounded-lg border border-line bg-surface p-6 shadow-modal focus:outline-none">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Flag className="size-4 text-blush-d" aria-hidden />
              <Dialog.Title className="font-serif text-[1.1rem] font-semibold text-ink">
                Report this review
              </Dialog.Title>
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                className="rounded-full p-1 text-mut hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-gold-500"
                aria-label="Close"
              >
                <X className="size-4" />
              </button>
            </Dialog.Close>
          </div>

          {submitted ? (
            <div className="mt-4 rounded-md border border-leaf-200 bg-leaf-50 px-4 py-3 text-[13.5px] text-ink">
              Report submitted. Our team will review it.
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              <div>
                <label htmlFor="report-reason" className="block text-[13px] font-semibold text-ink">
                  Reason <span className="text-blush-d">*</span>
                </label>
                <select
                  id="report-reason"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="mt-1.5 w-full rounded-md border-[1.5px] border-line-2 bg-surface-2 px-3.5 py-2.5 text-[14px] text-ink focus:border-gold-500 focus:bg-surface focus:outline-none"
                >
                  <option value="">Select a reason…</option>
                  {REASONS.map((r) => (
                    <option key={r.value} value={r.value}>{r.label}</option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="report-desc" className="block text-[13px] font-semibold text-ink">
                  Additional details{" "}
                  <span className="font-normal text-mut">(optional)</span>
                </label>
                <textarea
                  id="report-desc"
                  value={description}
                  onChange={(e) => setDescription(e.target.value.slice(0, MAX_DESC))}
                  rows={3}
                  maxLength={MAX_DESC}
                  placeholder="Any additional context…"
                  className="mt-1.5 w-full rounded-md border-[1.5px] border-line-2 bg-surface-2 px-3.5 py-2.5 text-[14px] text-ink placeholder:text-mut focus:border-gold-500 focus:bg-surface focus:outline-none resize-y"
                />
              </div>

              {error && (
                <p className="text-[13px] font-medium text-blush-d" role="alert">
                  {error}
                </p>
              )}

              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="flex-1 rounded-full border border-line-2 bg-surface-2 px-4 py-2.5 text-[13.5px] font-medium text-ink-2 hover:bg-surface active:scale-[0.97]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting || !reason}
                  className="flex-1 rounded-full bg-leaf-800 px-4 py-2.5 text-[13.5px] font-medium text-cream hover:bg-leaf-700 active:scale-[0.97] disabled:opacity-50"
                >
                  {submitting ? "Submitting…" : "Submit report"}
                </button>
              </div>
            </form>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
