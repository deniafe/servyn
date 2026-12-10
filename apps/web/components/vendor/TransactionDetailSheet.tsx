"use client";

import { X } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogClose,
} from "@/components/ui/dialog";
import type { TransactionItemDto } from "@servyn/shared";

function pence(minor: number): string {
  return `£${(minor / 100).toFixed(2)}`;
}

function formatDate(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

interface Props {
  tx: TransactionItemDto;
  open: boolean;
  onClose: () => void;
}

const STATE_LABELS: Record<string, string> = {
  requires_payment: "Awaiting payment",
  processing: "Processing",
  held: "Awaiting confirmation",
  releasable: "Processing payout",
  released: "Paid out",
  refund_pending: "Refund processing",
  refunded: "Refunded",
  disputed: "Under review",
  under_review: "Under review",
  error: "Error",
};

const RELEASE_BASIS_LABELS: Record<string, string> = {
  completion_confirm: "Customer confirmed completion",
  auto_48h: "Automatic release (48 hours)",
  delivery: "Delivery confirmed",
};

export function TransactionDetailSheet({ tx, open, onClose }: Props) {
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="fixed inset-y-0 right-0 left-auto m-0 flex h-full w-[min(430px,94vw)] translate-x-0 flex-col overflow-y-auto rounded-l-lg rounded-r-none border-y-0 border-r-0 border-l border-line bg-surface p-6 shadow-drawer data-[state=closed]:slide-out-to-right data-[state=open]:slide-in-from-right sm:max-w-none">
        <DialogHeader className="mb-5 flex-row items-start justify-between gap-3 space-y-0">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-gold-600">
              Transaction detail
            </p>
            <DialogTitle className="mt-0.5 font-serif text-[1.1rem] font-semibold text-ink">
              {tx.serviceTitle ?? "Booking payment"}
            </DialogTitle>
          </div>
          <DialogClose asChild>
            <button
              type="button"
              className="cursor-pointer rounded-full p-1 text-mut hover:bg-surface-2 hover:text-ink"
              aria-label="Close"
            >
              <X className="size-5" />
            </button>
          </DialogClose>
        </DialogHeader>

        <div className="flex-1 space-y-4">
          {/* Status */}
          <div className="flex items-center justify-between rounded-md bg-surface-2 px-4 py-3">
            <span className="text-[13px] text-ink-2">Status</span>
            <span className="text-[13px] font-semibold text-ink">
              {STATE_LABELS[tx.state] ?? tx.state}
            </span>
          </div>

          {/* Amounts */}
          <div className="rounded-lg border border-line bg-surface p-4 space-y-2.5 text-[13.5px]">
            <h3 className="font-serif text-[1rem] font-semibold text-ink">Payment breakdown</h3>
            <div className="flex justify-between text-ink-2">
              <span>Customer paid</span>
              <span>{pence(tx.amountMinor)}</span>
            </div>
            <div className="flex justify-between text-ink-2">
              <span>Servyn fee</span>
              <span>−{pence(tx.platformFeeMinor)}</span>
            </div>
            <div className="flex justify-between border-t border-line pt-2.5 font-semibold text-ink">
              <span>Your share</span>
              <span className="font-serif text-[1.1rem]">{pence(tx.vendorShareMinor)}</span>
            </div>
          </div>

          {/* Dates */}
          <div className="space-y-2 text-[13px]">
            {tx.heldAt && (
              <div className="flex justify-between">
                <span className="text-mut">Payment received</span>
                <span className="font-medium text-ink">{formatDate(tx.heldAt)}</span>
              </div>
            )}
            {tx.releasedAt && (
              <div className="flex justify-between">
                <span className="text-mut">Released</span>
                <span className="font-medium text-ink">{formatDate(tx.releasedAt)}</span>
              </div>
            )}
            {tx.releaseBasis && (
              <div className="flex justify-between">
                <span className="text-mut">Release reason</span>
                <span className="font-medium text-right text-ink">
                  {RELEASE_BASIS_LABELS[tx.releaseBasis] ?? tx.releaseBasis}
                </span>
              </div>
            )}
          </div>

          {/* Booking link */}
          {tx.bookingId && (
            <a
              href={`/bookings/${tx.bookingId}`}
              className="inline-flex items-center gap-1.5 rounded-full border border-line-2 bg-surface-2 px-4 py-2 text-[13px] font-medium text-ink hover:border-leaf-500 hover:bg-leaf-50"
            >
              View booking →
            </a>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
