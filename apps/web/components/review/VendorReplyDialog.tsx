"use client";

import * as React from "react";
import { Dialog } from "radix-ui";
import { useRouter } from "next/navigation";
import { z } from "zod/v4";
import { X, Sparkles } from "lucide-react";

const ReviewReplyAiResponseSchema = z.object({
  ok: z.boolean(),
  data: z.object({ draftReply: z.string() }).optional(),
  error: z.object({ message: z.string().optional() }).optional(),
});

interface VendorReplyDialogProps {
  open: boolean;
  onClose: () => void;
  reviewId: string;
  existingReply?: string | null;
}

const MAX_REPLY = 1000;
const COUNTER_THRESHOLD = 800;

export function VendorReplyDialog({
  open,
  onClose,
  reviewId,
  existingReply,
}: VendorReplyDialogProps) {
  const router = useRouter();
  const [reply, setReply] = React.useState(existingReply ?? "");
  const [submitting, setSubmitting] = React.useState(false);
  const [aiTone, setAiTone] = React.useState<"warm" | "professional" | "empathetic">("warm");
  const [aiDrafting, setAiDrafting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function handleDraftWithAi() {
    setAiDrafting(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/vendor/ai/review-reply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reviewId, tone: aiTone }),
      });
      const raw: unknown = await res.json();
      const parsed = ReviewReplyAiResponseSchema.safeParse(raw);
      if (!res.ok || !parsed.success || !parsed.data.ok || !parsed.data.data) {
        const msg = parsed.success ? parsed.data.error?.message : undefined;
        setError(msg ?? "Could not draft AI reply.");
        return;
      }
      setReply(parsed.data.data.draftReply.slice(0, MAX_REPLY));
    } catch {
      setError("Could not reach AI assistant. Please write your reply manually.");
    } finally {
      setAiDrafting(false);
    }
  }

  const [prevOpen, setPrevOpen] = React.useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) setReply(existingReply ?? "");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!reply.trim()) {
      setError("Reply cannot be empty.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/reviews/${encodeURIComponent(reviewId)}/vendor-reply`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reply: reply.trim() }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
        setError(data?.error?.message ?? "Could not save reply. Please try again.");
        return;
      }
      onClose();
      router.refresh();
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
            <Dialog.Title className="font-serif text-[1.1rem] font-semibold text-ink">
              {existingReply ? "Edit your reply" : "Reply to this review"}
            </Dialog.Title>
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

          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-line bg-surface-2 px-3 py-2">
              <div className="flex items-center gap-1.5">
                <Sparkles className="size-3.5 text-gold-600" aria-hidden />
                <span className="text-[12px] font-semibold text-ink-2">Tone:</span>
                {(["warm", "professional", "empathetic"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setAiTone(t)}
                    className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-medium capitalize transition-colors ${
                      aiTone === t
                        ? "bg-leaf-900 text-cream"
                        : "bg-surface text-mut hover:text-ink"
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={handleDraftWithAi}
                disabled={aiDrafting || submitting}
                className="rounded-full border border-line-2 bg-surface px-3 py-1 text-[12px] font-semibold text-leaf-800 hover:bg-leaf-50 disabled:opacity-50"
              >
                {aiDrafting ? "Drafting…" : "Draft with AI"}
              </button>
            </div>
            <div>
              <textarea
                value={reply}
                onChange={(e) => setReply(e.target.value.slice(0, MAX_REPLY))}
                rows={5}
                maxLength={MAX_REPLY}
                placeholder="Write a public reply to this review…"
                className="w-full rounded-md border-[1.5px] border-line-2 bg-surface-2 px-3.5 py-2.5 text-[14px] text-ink placeholder:text-mut focus:border-gold-500 focus:bg-surface focus:outline-none resize-y"
              />
              {reply.length >= COUNTER_THRESHOLD && (
                <p className="mt-1 text-right text-[11.5px] text-mut">
                  {reply.length}/{MAX_REPLY}
                </p>
              )}
              <p className="mt-1.5 text-[12px] text-mut">
                Your reply is public and visible to all customers.
              </p>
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
                disabled={submitting || !reply.trim()}
                className="flex-1 rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-4 py-2.5 text-[13.5px] font-semibold text-gold-ink shadow-gold active:scale-[0.97] disabled:opacity-50"
              >
                {submitting ? "Saving…" : existingReply ? "Update reply" : "Post reply"}
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
