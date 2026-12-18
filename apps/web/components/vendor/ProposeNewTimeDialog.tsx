"use client";

import * as React from "react";
import { Dialog } from 'radix-ui';
import { X } from "lucide-react";
import { toast } from "@/lib/toast";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  bookingId: string;
  currentScheduledAtIso: string;
  onSuccess: () => void;
}

export function ProposeNewTimeDialog({
  open,
  onOpenChange,
  bookingId,
  currentScheduledAtIso,
  onSuccess,
}: Props) {
  const minDate = new Date();
  minDate.setDate(minDate.getDate() + 1);
  const minDateStr = minDate.toISOString().slice(0, 10);

  const [date, setDate] = React.useState(minDateStr);
  const [time, setTime] = React.useState("09:00");
  const [note, setNote] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!date || !time) {
      setError("Please select a date and time.");
      return;
    }
    const proposed = new Date(`${date}T${time}:00`);
    if (Number.isNaN(proposed.getTime())) {
      setError("Invalid date or time.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/bookings/${bookingId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "reschedule_propose",
          proposedAt: proposed.toISOString(),
          note: note.trim() || undefined,
        }),
      });
      const data = (await res.json()) as { ok: boolean; error?: { message: string } };
      if (!data.ok) throw new Error(data.error?.message ?? "Action failed");
      toast.success("New time proposed. The customer will be notified.");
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
            <div>
              <Dialog.Title className="font-serif text-[1.1rem] font-semibold text-ink">
                Propose a new time
              </Dialog.Title>
              <p className="mt-1 text-[12.5px] text-mut">
                Current: {new Date(currentScheduledAtIso).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
              </p>
            </div>
            <Dialog.Close className="rounded-full p-1 text-mut hover:text-ink">
              <X className="size-4" />
            </Dialog.Close>
          </div>

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1.5 block text-[12.5px] font-semibold text-ink-2">Date</label>
                <input
                  type="date"
                  min={minDateStr}
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  required
                  className="w-full rounded-sm border border-line-2 bg-surface-2 px-3 py-2.5 text-[14px] text-ink focus:border-gold-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-[12.5px] font-semibold text-ink-2">Time</label>
                <input
                  type="time"
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                  required
                  className="w-full rounded-sm border border-line-2 bg-surface-2 px-3 py-2.5 text-[14px] text-ink focus:border-gold-500 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-[12.5px] font-semibold text-ink-2">
                Note to customer (optional)
              </label>
              <textarea
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={500}
                placeholder="Explain why you need to change the time…"
                className="w-full rounded-sm border border-line-2 bg-surface-2 px-3 py-2.5 text-[14px] text-ink placeholder:text-mut focus:border-gold-500 focus:outline-none"
              />
            </div>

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
                className="flex-1 cursor-pointer rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-4 py-2.5 text-[13px] font-semibold text-gold-ink shadow-gold hover:brightness-105 disabled:opacity-60"
              >
                {loading ? "Sending…" : "Send proposal"}
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}


