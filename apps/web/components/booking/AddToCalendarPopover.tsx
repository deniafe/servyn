"use client";

import * as React from "react";
import { Popover } from "radix-ui";
import { CalendarPlus, Download, ExternalLink } from "lucide-react";

export interface AddToCalendarPopoverProps {
  bookingId: string;
  title: string;
  scheduledAtIso: string;
  durationMinutes: number;
  vendorName: string;
}

function toGoogleDate(d: Date): string {
  return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

export function AddToCalendarPopover({
  bookingId,
  title,
  scheduledAtIso,
  durationMinutes,
  vendorName,
}: AddToCalendarPopoverProps) {
  const start = new Date(scheduledAtIso);
  const end = new Date(start.getTime() + durationMinutes * 60_000);
  const googleUrl = new URL("https://calendar.google.com/calendar/render");
  googleUrl.searchParams.set("action", "TEMPLATE");
  googleUrl.searchParams.set("text", `${title} — ${vendorName} (Servyn)`);
  googleUrl.searchParams.set("dates", `${toGoogleDate(start)}/${toGoogleDate(end)}`);
  googleUrl.searchParams.set("details", `Booked via Servyn (Ref: ${bookingId})`);

  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <button
          type="button"
          className="inline-flex items-center gap-2 rounded-full border border-line-2 bg-surface px-4 py-2.5 text-[13.5px] font-medium text-ink-2 transition-colors hover:border-leaf-500 hover:text-ink active:scale-[0.97]"
        >
          <CalendarPlus className="size-4 text-leaf-700" aria-hidden="true" />
          Add to calendar
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          sideOffset={6}
          className="z-[210] w-60 rounded-lg border border-line bg-surface p-2 shadow-modal outline-none"
        >
          <a
            href={googleUrl.toString()}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between rounded-md px-3 py-2 text-[13px] font-medium text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink"
          >
            <span>Google Calendar</span>
            <ExternalLink className="size-3.5 text-mut" aria-hidden="true" />
          </a>
          <a
            href={`/api/v1/bookings/${encodeURIComponent(bookingId)}/calendar.ics`}
            download
            className="flex items-center justify-between rounded-md px-3 py-2 text-[13px] font-medium text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink"
          >
            <span>Apple / Outlook (.ics)</span>
            <Download className="size-3.5 text-mut" aria-hidden="true" />
          </a>
          <Popover.Arrow className="fill-surface" />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
