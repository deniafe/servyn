"use client";

import * as React from "react";
import { Dialog } from 'radix-ui';
import { X } from "lucide-react";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  bookingId: string;
  serviceTitle: string;
  customerName: string;
  scheduledAtIso: string;
  onSuccess: () => void;
}

export function AcceptDeclineDialog({
  open,
  onOpenChange,
  bookingId,
  serviceTitle,
  customerName,
  scheduledAtIso,
  onSuccess,
}: Props) {
  const [mode, setMode] = React.useState<"accept" | "decline">("accept");
  const [reason, setReason] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (mode === "decline" && !reason.trim()) {
      setError("Please provide a reason for declining.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/bookings/${bookingId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: mode === "accept" ? "vendor_accept" : "vendor_decline",
          reason: reason.trim() || undefined,
        }),
      });
      const data = (await res.json()) as { ok: boolean; error?: { message: string } };
      if (!data.ok) throw new Error(data.error?.message ?? "Action failed");
      toast.success(mode === "accept" ? "Booking accepted!" : "Booking declined.");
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
            <div>
              <Dialog.Title className="font-serif text-[1.1rem] font-semibold text-ink">
                Accept or decline booking
              </Dialog.Title>
              <p className="mt-1 text-[13px] text-mut">
                {serviceTitle} with {customerName} ·{" "}
                {new Date(scheduledAtIso).toLocaleString("en-GB", {
                  weekday: "short",
                  day: "numeric",
                  month: "short",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </p>
            </div>
            <Dialog.Close className="rounded-full p-1 text-mut hover:text-ink">
              <X className="size-4" />
            </Dialog.Close>
          </div>

          {/* Mode selector */}
          <div className="mb-5 grid grid-cols-2 gap-2">
            {(["accept", "decline"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={cn(
                  "rounded-md border p-3 text-[13px] font-semibold capitalize transition-colors",
                  mode === m
                    ? m === "accept"
                      ? "border-leaf-400 bg-leaf-50 text-leaf-800"
                      : "border-blush text-blush-d bg-blush"
                    : "border-line bg-surface-2 text-ink-2 hover:border-line-2",
                )}
              >
                {m}
              </button>
            ))}
          </div>

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            {mode === "decline" && (
              <div>
                <label className="mb-1.5 block text-[12.5px] font-semibold text-ink-2">
                  Reason for declining <span className="text-blush-d">*</span>
                </label>
                <textarea
                  rows={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Let the customer know why you're unable to take this booking…"
                  className="w-full rounded-sm border border-line-2 bg-surface-2 px-3 py-2.5 text-[14px] text-ink placeholder:text-mut focus:border-gold-500 focus:outline-none"
                  required
                />
              </div>
            )}

            {error && (
              <p className="rounded-md bg-blush px-3 py-2 text-[13px] font-semibold text-blush-d">
                {error}
              </p>
            )}

            <div className="flex gap-2">
              <Dialog.Close className="flex-1 cursor-pointer rounded-full border border-line-2 bg-surface-2 px-4 py-2.5 text-[13px] font-semibold text-ink-2 hover:border-leaf-500">
                Cancel
              </Dialog.Close>
              <button
                type="submit"
                disabled={loading}
                className={cn(
                  "flex-1 cursor-pointer rounded-full px-4 py-2.5 text-[13px] font-semibold transition-all disabled:opacity-60",
                  mode === "accept"
                    ? "bg-linear-to-b from-grad-gold-1 to-grad-gold-2 text-gold-ink shadow-gold hover:brightness-105"
                    : "bg-leaf-800 text-cream hover:bg-leaf-700",
                )}
              >
                {loading ? "Processing…" : mode === "accept" ? "Accept booking" : "Decline booking"}
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}


