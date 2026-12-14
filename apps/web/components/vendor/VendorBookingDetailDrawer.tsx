"use client";

import * as React from "react";
import { Dialog } from 'radix-ui';
import Link from "next/link";
import { Calendar, Clock, ExternalLink, Shield, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { VendorBookingItemDto } from "@servyn/shared";
import { AcceptDeclineDialog } from "./AcceptDeclineDialog";
import { MarkCompleteDialog } from "./MarkCompleteDialog";

function formatMinorGBP(minor: number): string {
  return `£${(minor / 100).toFixed(2)}`;
}

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/London",
  });
}

const STATUS_PILL: Record<string, string> = {
  confirmed: "bg-mint text-mint-d",
  accepted: "bg-mint text-mint-d",
  completed: "bg-leaf-100 text-leaf-700",
  requested: "bg-butter text-butter-d",
  in_progress: "bg-sky text-sky-d",
  cancelled: "bg-blush text-blush-d",
  declined: "bg-blush text-blush-d",
  under_review: "bg-line text-mut",
};

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  booking: VendorBookingItemDto;
  onActionComplete: () => void;
}

export function VendorBookingDetailDrawer({ open, onOpenChange, booking, onActionComplete }: Props) {
  const [acceptOpen, setAcceptOpen] = React.useState(false);
  const [completeOpen, setCompleteOpen] = React.useState(false);

  function handleSuccess() {
    onOpenChange(false);
    onActionComplete();
  }

  return (
    <>
      <Dialog.Root open={open} onOpenChange={onOpenChange}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-leaf-950/55 backdrop-blur-xs" />
          <Dialog.Content className="fixed bottom-0 right-0 top-0 z-50 w-[min(430px,94vw)] rounded-l-lg border-l border-line bg-surface p-6 shadow-drawer overflow-y-auto">
            <div className="mb-5 flex items-start justify-between gap-2">
              <Dialog.Title className="font-serif text-[1.1rem] font-semibold text-ink">
                Booking details
              </Dialog.Title>
              <Dialog.Close className="rounded-full p-1 text-mut hover:text-ink">
                <X className="size-4" />
              </Dialog.Close>
            </div>

            {/* Status + service */}
            <div className="mb-5 space-y-3">
              <span
                className={cn(
                  "inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold",
                  STATUS_PILL[booking.status] ?? "bg-surface-2 text-mut",
                )}
              >
                {booking.status.replace(/_/g, " ")}
              </span>

              <div>
                <p className="font-serif text-[1.1rem] font-semibold text-ink">
                  {booking.serviceTitle}
                </p>
                <p className="mt-0.5 text-[12.5px] text-mut">with {booking.customerName}</p>
              </div>

              <div className="space-y-2 rounded-md border border-line bg-surface-2 px-3.5 py-3">
                <div className="flex items-center gap-2 text-[13px]">
                  <Calendar className="size-4 shrink-0 text-leaf-600" aria-hidden="true" />
                  <span className="text-ink-2">{formatDateTime(booking.scheduledAtIso)}</span>
                </div>
                <div className="flex items-center gap-2 text-[13px]">
                  <Clock className="size-4 shrink-0 text-leaf-600" aria-hidden="true" />
                  <span className="text-ink-2">{booking.durationMinutes} minutes</span>
                </div>
                {booking.hasChildcareDetails && (
                  <div className="flex items-center gap-2 text-[13px]">
                    <Shield className="size-4 shrink-0 text-leaf-700" aria-hidden="true" />
                    <span className="font-semibold text-leaf-800">Childcare booking</span>
                  </div>
                )}
              </div>

              {/* Notes */}
              {booking.notes && (
                <div className="rounded-md border border-line bg-surface-2 px-3.5 py-3">
                  <p className="text-[11.5px] font-bold uppercase tracking-wider text-mut">
                    Customer notes
                  </p>
                  <p className="mt-1 text-[13px] text-ink-2">{booking.notes}</p>
                </div>
              )}
            </div>

            {/* Price breakdown */}
            <div className="mb-5 space-y-2 rounded-md border border-line bg-surface-2 px-3.5 py-3">
              <p className="text-[11.5px] font-bold uppercase tracking-wider text-mut">
                Payment
              </p>
              <div className="flex justify-between text-[13px]">
                <span className="text-ink-2">Your price</span>
                <span className="font-semibold text-ink">{formatMinorGBP(booking.grossMinor)}</span>
              </div>
              <div className="flex justify-between text-[13px]">
                <span className="text-ink-2">Platform fee</span>
                <span className="text-mut">−{formatMinorGBP(booking.platformFeeMinor)}</span>
              </div>
              <div className="flex justify-between border-t border-line pt-2 text-[13.5px]">
                <span className="font-semibold text-ink">You receive</span>
                <span className="font-serif font-semibold text-leaf-800">
                  {formatMinorGBP(booking.vendorShareMinor)}
                </span>
              </div>
              {booking.paymentState && (
                <p className="text-[12px] text-mut">
                  Payment: {booking.paymentState.replace(/_/g, " ")}
                </p>
              )}
            </div>

            {/* Actions */}
            <div className="space-y-2">
              {booking.status === "requested" && (
                <button
                  type="button"
                  onClick={() => setAcceptOpen(true)}
                  className="w-full cursor-pointer rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-4 py-2.5 text-[13px] font-semibold text-gold-ink shadow-gold hover:brightness-105"
                >
                  Accept or decline
                </button>
              )}
              {(booking.status === "accepted" || booking.status === "confirmed") && (
                <button
                  type="button"
                  onClick={() => setCompleteOpen(true)}
                  className="w-full cursor-pointer rounded-full bg-leaf-800 px-4 py-2.5 text-[13px] font-semibold text-cream hover:bg-leaf-700"
                >
                  Mark complete
                </button>
              )}
              <Link
                href={`/vendor/bookings/${booking.id}`}
                className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-full border border-line-2 bg-surface-2 px-4 py-2.5 text-[13px] font-semibold text-ink-2 hover:border-leaf-500 hover:text-ink"
                onClick={() => onOpenChange(false)}
              >
                <ExternalLink className="size-3.5" />
                Full detail page
              </Link>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      <AcceptDeclineDialog
        open={acceptOpen}
        onOpenChange={setAcceptOpen}
        bookingId={booking.id}
        serviceTitle={booking.serviceTitle}
        customerName={booking.customerName}
        scheduledAtIso={booking.scheduledAtIso}
        onSuccess={handleSuccess}
      />
      <MarkCompleteDialog
        open={completeOpen}
        onOpenChange={setCompleteOpen}
        bookingId={booking.id}
        serviceTitle={booking.serviceTitle}
        onSuccess={handleSuccess}
      />
    </>
  );
}


