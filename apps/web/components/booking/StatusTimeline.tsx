"use client";

import * as React from "react";
import { StatusExplainerPopover } from "./StatusExplainerPopover";

export interface TimelineEventItem {
  readonly id: string;
  readonly status: string;
  readonly actorId: string;
  readonly at: number;
  readonly reason?: string | null;
  readonly proposedAt?: string | null;
  readonly capturedVia?: string | null;
  readonly actor?: "customer" | "vendor" | "admin" | "system" | null;
  readonly adminNote?: string | null;
}

const STATUS_LABELS: Record<string, string> = {
  requested: "Request sent",
  accepted: "Awaiting payment",
  declined: "Declined",
  confirmed: "Confirmed",
  in_progress: "In progress",
  vendor_complete: "Marked complete",
  completed: "Completed",
  cancelled: "Cancelled",
  disputed: "Disputed",
  under_review: "Under review",
  refunded: "Refunded",
};

function pillClass(status: string): string {
  switch (status) {
    case "confirmed":
    case "completed":
    case "vendor_complete":
      return "bg-mint text-mint-d";
    case "accepted":
    case "requested":
    case "in_progress":
      return "bg-gold-50 text-gold-700";
    case "declined":
    case "cancelled":
    case "disputed":
      return "bg-blush text-blush-d";
    default:
      return "bg-surface-2 text-ink-2";
  }
}

function formatUtc(ms: number): string {
  return new Date(ms).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  });
}

export function StatusTimeline({
  events,
  currentStatus,
  customerId,
  viewerRole = "customer",
}: {
  events: ReadonlyArray<TimelineEventItem>;
  currentStatus: string;
  customerId: string;
  viewerRole?: "customer" | "vendor";
}) {
  return (
    <ol className="space-y-4">
      {events.map((ev, idx) => {
        const isLast = idx === events.length - 1;
        const label = STATUS_LABELS[ev.status] ?? ev.status;
        const actorLabel =
          ev.actor === "admin"
            ? "Servyn Admin"
            : ev.actor === "system"
              ? "System"
              : ev.actorId === customerId
                ? viewerRole === "customer"
                  ? "You"
                  : "Customer"
                : viewerRole === "vendor"
                  ? "You"
                  : "Vendor";

        return (
          <li key={ev.id} className="relative flex gap-3.5 pl-1">
            <div className="flex flex-col items-center">
              <span
                className={`mt-1.5 size-2.5 shrink-0 rounded-full ${
                  isLast ? "bg-leaf-600 ring-4 ring-leaf-50" : "bg-line-2"
                }`}
              />
              {!isLast && <span className="mt-1 w-px flex-1 bg-line" aria-hidden="true" />}
            </div>

            <div className="flex-1 pb-2">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold ${pillClass(
                    ev.status,
                  )}`}
                >
                  {label}
                </span>
                {isLast && ev.status === currentStatus && (
                  <StatusExplainerPopover status={ev.status} />
                )}
                <span className="text-[12px] text-mut">
                  by {actorLabel} · {formatUtc(ev.at)} UTC
                </span>
              </div>

              {ev.reason && <p className="mt-1 text-[13px] text-ink-2">{ev.reason}</p>}
              {ev.adminNote && ev.adminNote !== ev.reason && (
                <p className="mt-1 text-[12.5px] text-mut">Admin note: {ev.adminNote}</p>
              )}
              {ev.proposedAt && (
                <p className="mt-1 text-[13px] text-ink-2">
                  Proposed new time:{" "}
                  <span className="font-medium text-ink">
                    {new Date(ev.proposedAt).toLocaleString("en-GB", {
                      weekday: "short",
                      day: "numeric",
                      month: "short",
                      hour: "2-digit",
                      minute: "2-digit",
                      timeZone: "UTC",
                    })}{" "}
                    UTC
                  </span>
                </p>
              )}
              {ev.capturedVia === "test_mode" && (
                <p className="mt-1 text-[12px] text-mut">Captured in test mode (no money moved)</p>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
