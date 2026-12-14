"use client";

import * as React from "react";
import { Dialog } from "radix-ui";
import { AlertTriangle, X } from "lucide-react";
import { toast } from "@/lib/toast";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  bookingId: string;
  serviceTitle: string;
  grossMinor: number;
  onSuccess: () => void;
}

const CANCEL_REASONS = [
  "Illness or emergency",
  "Schedule conflict",
  "Unable to provide service",
  "Other",
] as const;

function formatMinorGBP(minor: number): string {
  return `£${(minor / 100).toFixed(2)}`;
}

export function VendorCancelDialog({
  open,
  onOpenChange,
  bookingId,
  serviceTitle,
  grossMinor,
  onSuccess,
}: Props) {
  const [reason, setReason] = React.useState<string>(CANCEL_REASONS[0]);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/bookings/${bookingId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "vendor_cancel", reason }),
      });
      const data = (await res.json()) as { ok: boolean; error?: { message: string } };
      if (!data.ok) throw new Error(data.error?.message ?? "Cancellation failed");
      toast.success("Booking cancelled. The customer has been refunded in full.");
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
          <div className="mb-4 flex items-start justify-between gap-2">
            <Dialog.Title className="font-serif text-[1.1rem] font-semibold text-ink">
              Cancel booking?
            </Dialog.Title>
            <Dialog.Close className="rounded-full p-1 text-mut hover:text-ink">
              <X className="size-4" />
            </Dialog.Close>
          </div>

          <div className="mb-4 flex items-start gap-3 rounded-md border border-gold-300 bg-gold-50 px-3.5 py-3">
            <AlertTriangle className="mt-0.5 size-4.5 shrink-0 text-gold-600" aria-hidden="true" />
            <div className="text-[13px] leading-[1.6] text-ink-2">
              <p className="font-semibold text-ink">
                You will refund 100% ({formatMinorGBP(grossMinor)}) because vendor cancellations are
                always fully refunded.
              </p>
              <p className="mt-1 text-[12px] text-mut">
                Cancelling &ldquo;{serviceTitle}&rdquo; returns the full protected payment to the
                customer, including Servyn&apos;s platform fee.
              </p>
            </div>
          </div>

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-[12.5px] font-semibold text-ink-2">
                Reason for cancellation
              </label>
              <select
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full rounded-sm border border-line-2 bg-surface-2 px-3 py-2.5 text-[14px] text-ink focus:border-gold-500 focus:outline-none"
              >
                {CANCEL_REASONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            {error && (
              <p className="rounded-md bg-blush px-3 py-2 text-[13px] font-semibold text-blush-d">
                {error}
              </p>
            )}

            <div className="flex gap-2">
              <Dialog.Close className="flex-1 cursor-pointer rounded-full border border-line-2 bg-surface-2 px-4 py-2.5 text-[13px] font-semibold text-ink-2 hover:border-leaf-500">
                Keep booking
              </Dialog.Close>
              <button
                type="submit"
                disabled={loading}
                className="flex-1 cursor-pointer rounded-full bg-danger px-4 py-2.5 text-[13px] font-semibold text-cream hover:brightness-110 disabled:opacity-60"
              >
                {loading ? "Cancelling…" : "Confirm cancellation"}
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
