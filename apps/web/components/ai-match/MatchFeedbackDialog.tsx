"use client";

import * as React from "react";
import { ThumbsDown, ThumbsUp } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

export interface MatchFeedbackDialogProps {
  query: string;
  matchSource: "ai" | "classic";
}

export function MatchFeedbackDialog({ query, matchSource }: MatchFeedbackDialogProps) {
  const [open, setOpen] = React.useState(false);
  const [helpful, setHelpful] = React.useState<boolean | null>(null);
  const [comment, setComment] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [submitted, setSubmitted] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (helpful === null) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/ai-match/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          helpful,
          query,
          comment: comment.trim() || undefined,
          matchSource,
        }),
      });
      if (!res.ok) {
        setError("Could not send feedback right now. Please try again.");
        return;
      }
      setSubmitted(true);
    } catch {
      setError("Network error while sending feedback.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) {
          setSubmitted(false);
          setError(null);
        }
      }}
    >
      <DialogTrigger asChild>
        <button
          type="button"
          className="cursor-pointer text-xs font-semibold text-leaf-700 underline hover:text-leaf-800"
        >
          Was this helpful?
        </button>
      </DialogTrigger>
      <DialogContent className="rounded-lg border border-line bg-surface p-6 shadow-modal sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-serif text-xl font-semibold text-ink">
            Feedback on match quality
          </DialogTitle>
          <DialogDescription className="text-sm text-ink-2">
            Tell us whether these results matched what you were looking for.
          </DialogDescription>
        </DialogHeader>

        {submitted ? (
          <div className="rounded-md bg-mint px-4 py-3 text-sm font-medium text-mint-d">
            Thank you — your feedback helps us improve Servyn search.
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setHelpful(true)}
                aria-pressed={helpful === true}
                className={`flex cursor-pointer items-center justify-center gap-2 rounded-md border-[1.5px] px-3 py-2.5 text-sm font-semibold transition-colors ${
                  helpful === true
                    ? "border-gold-500 bg-gold-50 text-ink"
                    : "border-line-2 bg-surface-2 text-ink-2 hover:border-leaf-500"
                }`}
              >
                <ThumbsUp className="size-4" aria-hidden="true" />
                <span>Yes, helpful</span>
              </button>
              <button
                type="button"
                onClick={() => setHelpful(false)}
                aria-pressed={helpful === false}
                className={`flex cursor-pointer items-center justify-center gap-2 rounded-md border-[1.5px] px-3 py-2.5 text-sm font-semibold transition-colors ${
                  helpful === false
                    ? "border-gold-500 bg-gold-50 text-ink"
                    : "border-line-2 bg-surface-2 text-ink-2 hover:border-leaf-500"
                }`}
              >
                <ThumbsDown className="size-4" aria-hidden="true" />
                <span>Not quite</span>
              </button>
            </div>

            <div>
              <label htmlFor="ai-match-feedback-comment" className="block text-xs font-semibold text-ink-2">
                Optional note
              </label>
              <textarea
                id="ai-match-feedback-comment"
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                maxLength={500}
                rows={3}
                placeholder="What was missing or off-target?"
                className="mt-1.5 w-full rounded-md border-[1.5px] border-line-2 bg-surface-2 px-3 py-2 text-sm text-ink placeholder:text-mut focus:border-gold-500 focus:bg-surface focus:outline-none"
              />
            </div>

            {error ? (
              <p className="rounded-md bg-blush px-3 py-2 text-xs font-medium text-blush-d">
                {error}
              </p>
            ) : null}

            <DialogFooter>
              <button
                type="submit"
                disabled={helpful === null || submitting}
                className="inline-flex cursor-pointer items-center justify-center rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-5 py-2 text-xs font-semibold text-gold-ink shadow-gold transition-all hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submitting ? "Sending..." : "Submit feedback"}
              </button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
