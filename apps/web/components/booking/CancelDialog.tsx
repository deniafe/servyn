"use client";

import * as React from "react";
import { Dialog } from "radix-ui";
import { bookingAction, refundPreviewAction } from "@/app/(customer)/bookings/actions";
import { CancellationConfirmedDialog } from "./CancellationConfirmedDialog";

export interface CancelDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  bookingId: string;
}

function pence(minor: number): string {
  return `£${(minor / 100).toFixed(2)}`;
}

export function CancelDialog({ open, onOpenChange, bookingId }: CancelDialogProps) {
  const [refundMinor, setRefundMinor] = React.useState<number | null>(null);
  const [loadingPreview, setLoadingPreview] = React.useState(false);
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [confirmed, setConfirmed] = React.useState<{ status: string; refundMinor: number } | null>(
    null,
  );

  React.useEffect(() => {
    if (!open) return;
    let active = true;
    refundPreviewAction(bookingId).then((res) => {
      if (!active) return;
      setLoadingPreview(false);
      if (res.ok) setRefundMinor(res.data.refundMinor);
      else setError(res.error.message);
    });
    return () => {
      active = false;
    };
  }, [open, bookingId]);

  const [prevOpen, setPrevOpen] = React.useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setLoadingPreview(true);
      setError(null);
      setRefundMinor(null);
    }
  }

  async function handleConfirm() {
    setPending(true);
    setError(null);
    const res = await bookingAction(bookingId, { action: "customer_cancel" });
    setPending(false);
    if (!res.ok) {
      setError(res.error.message);
      return;
    }
    onOpenChange(false);
    setConfirmed(res.data);
  }

  return (
    <>
      <Dialog.Root open={open} onOpenChange={onOpenChange}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-[195] bg-leaf-950/55 backdrop-blur-xs" />
          <Dialog.Content className="fixed left-1/2 top-1/2 z-[200] w-[min(460px,94vw)] -translate-x-1/2 -translate-y-1/2 rounded-lg border border-line bg-surface p-6 shadow-modal outline-none">
            <Dialog.Title className="font-serif text-[1.25rem] font-semibold leading-tight text-ink">
              Cancel this booking?
            </Dialog.Title>
            <div className="mt-3 rounded-md border border-line bg-surface-2 p-3.5 text-[13.5px] text-ink-2">
              {loadingPreview ? (
                <p className="text-mut">Checking your pinned cancellation policy…</p>
              ) : refundMinor !== null ? (
                <p>
                  Estimated refund:{" "}
                  <span className="font-semibold text-ink">{pence(refundMinor)}</span>
                  {refundMinor === 0 && " (pre-payment or within 24 hours of start)."}
                </p>
              ) : null}
            </div>
            {error && <p className="mt-2.5 text-[13px] text-blush-d">{error}</p>}
            <div className="mt-5 flex justify-end gap-3">
              <Dialog.Close className="rounded-full border border-line-2 bg-surface-2 px-5 py-2.5 text-[13.5px] font-medium text-ink-2 active:scale-[0.97]">
                Keep booking
              </Dialog.Close>
              <button
                type="button"
                disabled={pending || loadingPreview}
                onClick={handleConfirm}
                className="rounded-full bg-blush-d px-5 py-2.5 text-[13.5px] font-semibold text-cream active:scale-[0.97] disabled:opacity-50"
              >
                {pending ? "Cancelling…" : "Confirm cancellation"}
              </button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {confirmed && (
        <CancellationConfirmedDialog
          open={!!confirmed}
          onOpenChange={(v) => {
            if (!v) setConfirmed(null);
          }}
          status={confirmed.status}
          refundMinor={confirmed.refundMinor}
        />
      )}
    </>
  );
}
