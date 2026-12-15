"use client";

import * as React from "react";
import { Popover } from "radix-ui";
import { Info } from "lucide-react";

const STATUS_COPY: Record<string, { title: string; body: string }> = {
  requested: {
    title: "Awaiting vendor response",
    body: "Your request has been sent. No payment is taken until the vendor accepts.",
  },
  accepted: {
    title: "Awaiting payment",
    body: "The vendor has accepted your booking. Complete payment to confirm your slot.",
  },
  declined: {
    title: "Declined",
    body: "The vendor could not take this booking. You have not been charged.",
  },
  confirmed: {
    title: "Confirmed",
    body: "Your slot is booked and your protected payment is held until the service is complete.",
  },
  in_progress: {
    title: "In progress",
    body: "Your appointment or event is currently underway.",
  },
  vendor_complete: {
    title: "Marked complete by vendor",
    body: "The vendor marked this service complete. Confirm everything was satisfactory to finish.",
  },
  completed: {
    title: "Completed",
    body: "This booking is complete and settled.",
  },
  cancelled: {
    title: "Cancelled",
    body: "This booking was cancelled according to the pinned cancellation policy.",
  },
  disputed: {
    title: "Disputed",
    body: "A dispute is open and protected payment is paused while it is reviewed.",
  },
  under_review: {
    title: "Under review",
    body: "Payment is paused while our team reviews the booking.",
  },
  refunded: {
    title: "Refunded",
    body: "The applicable refund has been issued per the booking's pinned policy.",
  },
};

export function StatusExplainerPopover({ status }: { status: string }) {
  const copy = STATUS_COPY[status] ?? {
    title: status,
    body: "Current booking state.",
  };

  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <button
          type="button"
          aria-label={`Explain status: ${copy.title}`}
          className="inline-flex size-5 items-center justify-center rounded-full text-mut transition-colors hover:bg-surface-2 hover:text-ink"
        >
          <Info className="size-3.5" aria-hidden="true" />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          sideOffset={6}
          className="z-[210] w-64 rounded-lg border border-line bg-surface p-3.5 text-[12.5px] leading-[1.5] text-ink-2 shadow-modal outline-none"
        >
          <p className="font-semibold text-ink">{copy.title}</p>
          <p className="mt-1">{copy.body}</p>
          <Popover.Arrow className="fill-surface" />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
