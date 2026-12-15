"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Dialog } from "radix-ui";
import { TriangleAlert } from "lucide-react";
import { bookingAction } from "@/app/(customer)/bookings/actions";

const REASONS = [
  { value: "service_not_delivered", label: "The service was not delivered" },
  { value: "quality_issue", label: "Quality was not as described" },
  { value: "no_show", label: "The vendor did not show up" },
  { value: "unauthorised_charge", label: "I was charged for something else" },
  { value: "other", label: "Something else" },
] as const;

type Reason = (typeof REASONS)[number]["value"];

export interface ReportProblemDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  bookingId: string;
}

/**
 * U15: customer "Report a problem" — opens the minimal dispute that gates the
 * auto-release. Reason + description only; the full dispute lifecycle
 * (evidence, resolution) is U16.
 */
export function ReportProblemDialog({ open, onOpenChange, bookingId }: ReportProblemDialogProps) {
  const router = useRouter();
  const [reason, setReason] = React.useState<Reason>("service_not_delivered");
  const [description, setDescription] = React.useState("");
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [paused, setPaused] = React.useState(false);

  const [prevOpen, setPrevOpen] = React.useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setError(null);
      setPaused(false);
    }
  }

  async function handleSubmit() {
    const trimmed = description.trim();
    if (trimmed.length === 0) {
      setError("Please describe what went wrong — even a sentence helps.");
      return;
    }
    setPending(true);
    setError(null);
    const res = await bookingAction(bookingId, {
      action: "open_dispute",
      reason,
      description: trimmed,
    });
    setPending(false);
    if (!res.ok) {
      setError(res.error.message);
      return;
    }
    setPaused(true);
    router.refresh();
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[195] bg-leaf-950/55 backdrop-blur-xs" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-[200] w-[min(480px,94vw)] -translate-x-1/2 -translate-y-1/2 rounded-lg border border-line bg-surface p-6 shadow-modal outline-none">
          {paused ? (
            <>
              <Dialog.Title className="font-serif text-[1.25rem] font-semibold leading-tight text-ink">
                Payment paused
              </Dialog.Title>
              <p className="mt-2.5 text-[13.5px] leading-[1.6] text-ink-2">
                Thank you — we&apos;ve paused the protected payment for this booking. Nothing
                will be released automatically. Our team will review the details and be in
                touch through Servyn chat, where you can add more information at any time.
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-end gap-3">
                <Link
                  href={`/bookings/${encodeURIComponent(bookingId)}`}
                  className="rounded-full border border-line-2 bg-surface-2 px-5 py-2.5 text-[13.5px] font-medium text-ink-2 active:scale-[0.97]"
                  onClick={() => onOpenChange(false)}
                >
                  View booking details
                </Link>
                <Dialog.Close className="rounded-full bg-leaf-800 px-5 py-2.5 text-[13.5px] font-semibold text-cream active:scale-[0.97]">
                  Close
                </Dialog.Close>
              </div>
            </>
          ) : (
            <>
              <Dialog.Title className="flex items-center gap-2.5 font-serif text-[1.25rem] font-semibold leading-tight text-ink">
                <TriangleAlert className="size-5 text-gold-600" aria-hidden="true" />
                Report a problem
              </Dialog.Title>
              <p className="mt-2.5 text-[13.5px] leading-[1.6] text-ink-2">
                Reporting a problem pauses the protected payment — the vendor is not paid
                until we&apos;ve looked into it. This replaces the automatic 48-hour release.
              </p>

              <label className="mt-4 block text-[12px] font-semibold uppercase tracking-wide text-mut">
                What went wrong?
              </label>
              <select
                value={reason}
                onChange={(e) => setReason(e.target.value as Reason)}
                className="mt-1.5 w-full rounded-sm border border-line-2 bg-surface-2 px-3 py-2.5 text-[13.5px] text-ink outline-none focus:border-gold-500"
              >
                {REASONS.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </select>

              <label className="mt-3.5 block text-[12px] font-semibold uppercase tracking-wide text-mut">
                Tell us more
              </label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={4}
                maxLength={2000}
                placeholder="Describe what happened…"
                className="mt-1.5 w-full resize-none rounded-sm border border-line-2 bg-surface-2 px-3 py-2.5 text-[13.5px] leading-[1.6] text-ink outline-none focus:border-gold-500"
              />

              {error && <p className="mt-2.5 text-[13px] text-blush-d">{error}</p>}

              <div className="mt-5 flex justify-end gap-3">
                <Dialog.Close className="rounded-full border border-line-2 bg-surface-2 px-5 py-2.5 text-[13.5px] font-medium text-ink-2 active:scale-[0.97]">
                  Cancel
                </Dialog.Close>
                <button
                  type="button"
                  disabled={pending}
                  onClick={handleSubmit}
                  className="rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-5 py-2.5 text-[13.5px] font-semibold text-gold-ink shadow-gold active:scale-[0.97] disabled:opacity-50"
                >
                  {pending ? "Pausing payment…" : "Report problem"}
                </button>
              </div>
            </>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
