"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Dialog } from "radix-ui";

export interface QuoteRequestFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  vendorSlug: string;
  vendorName: string;
  serviceId?: string;
  serviceTitle?: string;
}

export function QuoteRequestFormDialog({
  open,
  onOpenChange,
  vendorSlug,
  vendorName,
  serviceId,
  serviceTitle,
}: QuoteRequestFormDialogProps) {
  const router = useRouter();
  const [description, setDescription] = React.useState("");
  const [preferredDate, setPreferredDate] = React.useState("");
  const [guestCount, setGuestCount] = React.useState("");
  const [budgetPounds, setBudgetPounds] = React.useState("");
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const [prevOpen, setPrevOpen] = React.useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setDescription("");
      setPreferredDate("");
      setGuestCount("");
      setBudgetPounds("");
      setError(null);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (description.trim().length < 10) {
      setError("Please describe what you need (at least 10 characters).");
      return;
    }
    setPending(true);
    setError(null);

    try {
      const res = await fetch("/api/v1/quotes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          vendorSlug,
          ...(serviceId ? { serviceId } : {}),
          request: {
            description: description.trim(),
            ...(preferredDate ? { preferredDates: [preferredDate] } : {}),
            ...(guestCount ? { guestCount: Number(guestCount) } : {}),
            ...(budgetPounds ? { budgetPounds: Number(budgetPounds) } : {}),
          },
        }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        data?: { quoteId: string };
        error?: { message?: string };
      };
      if (!res.ok || !data.ok || !data.data) {
        setError(data.error?.message ?? "Could not send quote request.");
        setPending(false);
        return;
      }
      onOpenChange(false);
      router.push(`/quotes/${encodeURIComponent(data.data.quoteId)}`);
    } catch {
      setError("Network error. Please try again.");
      setPending(false);
    }
  }

  const inputClass =
    "w-full rounded-sm border border-line-2 bg-surface-2 px-3 py-2.5 text-[14px] text-ink outline-none focus:border-gold-500 focus:bg-surface";

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[195] bg-leaf-950/55 backdrop-blur-xs" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-[200] w-[min(500px,94vw)] -translate-x-1/2 -translate-y-1/2 rounded-lg border border-line bg-surface p-6 shadow-modal outline-none">
          <Dialog.Title className="font-serif text-[1.25rem] font-semibold leading-tight text-ink">
            Request a quote from {vendorName}
          </Dialog.Title>
          {serviceTitle && (
            <p className="mt-1 text-[13px] text-mut">Service: {serviceTitle}</p>
          )}
          <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
            <div>
              <label className="mb-1 block text-[12px] font-semibold uppercase tracking-wide text-mut">
                What do you need?
              </label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={4}
                required
                minLength={10}
                maxLength={2000}
                placeholder="Tell the vendor about your event, date flexibility, and requirements…"
                className={inputClass}
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-[12px] font-semibold uppercase tracking-wide text-mut">
                  Preferred date
                </label>
                <input
                  type="date"
                  value={preferredDate}
                  onChange={(e) => setPreferredDate(e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-semibold uppercase tracking-wide text-mut">
                  Guests
                </label>
                <input
                  type="number"
                  min={1}
                  max={10000}
                  value={guestCount}
                  onChange={(e) => setGuestCount(e.target.value)}
                  placeholder="Optional"
                  className={inputClass}
                />
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-semibold uppercase tracking-wide text-mut">
                  Budget (£)
                </label>
                <input
                  type="number"
                  min={0}
                  max={100000}
                  value={budgetPounds}
                  onChange={(e) => setBudgetPounds(e.target.value)}
                  placeholder="Optional"
                  className={inputClass}
                />
              </div>
            </div>

            {error && <p className="text-[13px] text-blush-d">{error}</p>}

            <div className="mt-5 flex justify-end gap-3">
              <Dialog.Close className="rounded-full border border-line-2 bg-surface-2 px-5 py-2.5 text-[13.5px] font-medium text-ink-2">
                Cancel
              </Dialog.Close>
              <button
                type="submit"
                disabled={pending}
                className="rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-5 py-2.5 text-[13.5px] font-semibold text-gold-ink shadow-gold active:scale-[0.97] disabled:opacity-50"
              >
                {pending ? "Sending…" : "Send quote request"}
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
