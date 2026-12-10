"use client";

import * as React from "react";
import Link from "next/link";
import { Dialog } from "radix-ui";
import { X } from "lucide-react";
import { rebookDraftAction } from "@/app/(customer)/bookings/actions";

export interface RebookQuickConfirmSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  bookingId: string;
}

export function RebookQuickConfirmSheet({
  open,
  onOpenChange,
  bookingId,
}: RebookQuickConfirmSheetProps) {
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [draft, setDraft] = React.useState<{
    serviceId: string;
    serviceTitle: string;
    previousAddOns: Array<{ id: string; quantity: number }>;
  } | null>(null);
  const [unavailableMsg, setUnavailableMsg] = React.useState<string | null>(null);

  const [prevOpen, setPrevOpen] = React.useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setLoading(true);
      setError(null);
      setDraft(null);
      setUnavailableMsg(null);
    }
  }

  React.useEffect(() => {
    if (!open) return;
    let active = true;
    rebookDraftAction(bookingId).then((res) => {
      if (!active) return;
      setLoading(false);
      if (!res.ok) {
        setError(res.error.message);
        return;
      }
      if (!res.data.ok) {
        setUnavailableMsg(res.data.message ?? "This service is no longer available.");
        return;
      }
      setDraft(res.data.draft ?? null);
    });
    return () => {
      active = false;
    };
  }, [open, bookingId]);

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-200 bg-leaf-950/55 backdrop-blur-xs" />
        <Dialog.Content className="fixed inset-y-0 right-0 z-200 flex w-[min(430px,94vw)] flex-col rounded-l-lg border-l border-line bg-surface p-6 shadow-drawer focus:outline-none">
          <div className="flex items-start justify-between gap-3">
            <div>
              <Dialog.Title className="font-serif text-[1.25rem] font-semibold leading-tight text-ink">
                Book again
              </Dialog.Title>
              <p className="mt-1 text-[13px] text-mut">
                We&apos;ll prefill your previous add-ons and notes — just pick a new date and time.
              </p>
            </div>
            <Dialog.Close
              aria-label="Close"
              className="rounded-full p-1.5 text-mut hover:bg-surface-2 hover:text-ink"
            >
              <X className="size-4" />
            </Dialog.Close>
          </div>

          <div className="mt-6 flex-1">
            {loading && <p className="text-[13.5px] text-mut">Checking availability…</p>}
            {error && <p className="text-[13.5px] text-blush-d">{error}</p>}
            {unavailableMsg && (
              <div className="rounded-md border border-line bg-surface-2 p-4 text-[13.5px] text-ink-2">
                <p className="font-semibold text-ink">No longer available</p>
                <p className="mt-1">{unavailableMsg}</p>
              </div>
            )}
            {draft && (
              <div className="rounded-md border border-line bg-surface-2 p-4 text-[13.5px]">
                <p className="font-semibold text-ink">{draft.serviceTitle}</p>
                <p className="mt-1 text-mut">
                  {draft.previousAddOns.length === 0
                    ? "No add-ons from previous booking"
                    : `${draft.previousAddOns.length} add-on${
                        draft.previousAddOns.length === 1 ? "" : "s"
                      } pre-selected`}
                </p>
              </div>
            )}
          </div>

          <div className="mt-5 flex justify-end gap-3 border-t border-line pt-4">
            <Dialog.Close className="rounded-full border border-line-2 bg-surface-2 px-5 py-2.5 text-[13.5px] font-medium text-ink-2 active:scale-[0.97]">
              Close
            </Dialog.Close>
            {draft && (
              <Link
                href={`/book/${encodeURIComponent(draft.serviceId)}?rebookFrom=${encodeURIComponent(bookingId)}`}
                className="rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-5 py-2.5 text-[13.5px] font-semibold text-gold-ink shadow-gold active:scale-[0.97]"
              >
                Choose date &amp; time
              </Link>
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
