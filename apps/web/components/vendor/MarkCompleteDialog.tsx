"use client";

import * as React from "react";
import { Dialog } from 'radix-ui';
import { CheckCircle2, X } from "lucide-react";
import { toast } from "@/lib/toast";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  bookingId: string;
  serviceTitle: string;
  onSuccess: () => void;
}

export function MarkCompleteDialog({ open, onOpenChange, bookingId, serviceTitle, onSuccess }: Props) {
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function handleConfirm() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/bookings/${bookingId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "mark_complete" }),
      });
      const data = (await res.json()) as { ok: boolean; error?: { message: string } };
      if (!data.ok) throw new Error(data.error?.message ?? "Action failed");
      toast.success("Booking marked as complete. The 48-hour confirmation window has started.");
      onOpenChange(false);
      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-leaf-950/55 backdrop-blur-xs" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[min(480px,94vw)] -translate-x-1/2 -translate-y-1/2 rounded-lg border border-line bg-surface p-6 shadow-modal">
          <div className="mb-5 flex items-start justify-between gap-2">
            <Dialog.Title className="font-serif text-[1.1rem] font-semibold text-ink">
              Mark as complete?
            </Dialog.Title>
            <Dialog.Close className="rounded-full p-1 text-mut hover:text-ink">
              <X className="size-4" />
            </Dialog.Close>
          </div>

          <div className="mb-5 flex items-start gap-3 rounded-md border border-leaf-200 bg-leaf-50 px-3.5 py-3">
            <CheckCircle2 className="mt-0.5 size-4.5 shrink-0 text-leaf-600" aria-hidden="true" />
            <div className="text-[13px] leading-[1.6] text-ink-2">
              <p>
                Marking <strong>&ldquo;{serviceTitle}&rdquo;</strong> as complete will start a 48-hour
                confirmation window. The customer will be asked to confirm everything was satisfactory
                before payment is released to you.
              </p>
              <p className="mt-1.5 text-[12px] text-mut">
                If the customer doesn&rsquo;t respond within 48 hours, the protected payment releases
                automatically.
              </p>
            </div>
          </div>

          {error && (
            <p className="mb-4 rounded-md bg-blush px-3 py-2 text-[13px] font-semibold text-blush-d">
              {error}
            </p>
          )}

          <div className="flex gap-2">
            <Dialog.Close className="flex-1 cursor-pointer rounded-full border border-line-2 bg-surface-2 px-4 py-2.5 text-[13px] font-semibold text-ink-2 hover:border-leaf-500">
              Not yet
            </Dialog.Close>
            <button
              type="button"
              disabled={loading}
              onClick={() => void handleConfirm()}
              className="flex-1 cursor-pointer rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-4 py-2.5 text-[13px] font-semibold text-gold-ink shadow-gold hover:brightness-105 disabled:opacity-60"
            >
              {loading ? "Processing…" : "Mark complete"}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}


