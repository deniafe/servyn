"use client";

import * as React from "react";
import Link from "next/link";
import type { BookingListRow } from "@/lib/booking-data";

type TabKey = "upcoming" | "past" | "cancelled";

const UPCOMING_STATUSES = new Set([
  "requested",
  "accepted",
  "confirmed",
  "in_progress",
  "vendor_complete",
  "disputed",
  "under_review",
]);
const PAST_STATUSES = new Set(["completed"]);
const CANCELLED_STATUSES = new Set(["cancelled", "declined", "refunded"]);

function statusLabel(row: BookingListRow): string {
  switch (row.status) {
    case "requested":
      return "Awaiting vendor response";
    case "accepted":
      return "Awaiting payment";
    case "confirmed":
      return "Confirmed";
    case "in_progress":
      return "In progress";
    case "vendor_complete":
      return "Confirm complete";
    case "completed":
      return "Completed";
    case "declined":
      return "Declined";
    case "cancelled":
      return "Cancelled";
    case "refunded":
      return "Refunded";
    case "disputed":
      return "Disputed";
    case "under_review":
      return "Under review";
    default:
      return row.status;
  }
}

function pillClass(status: string): string {
  switch (status) {
    case "confirmed":
    case "completed":
      return "bg-mint text-mint-d";
    case "accepted":
    case "requested":
    case "in_progress":
      return "bg-gold-50 text-gold-700";
    case "vendor_complete":
      // U15: action needed — the customer must confirm (or the payment auto-releases).
      return "bg-butter text-butter-d";
    case "declined":
    case "cancelled":
    case "disputed":
      return "bg-blush text-blush-d";
    default:
      return "bg-surface-2 text-ink-2";
  }
}

function formatScheduled(iso: string): string {
  return new Date(iso).toLocaleString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  });
}

function pence(minor: number): string {
  return `£${(minor / 100).toFixed(2)}`;
}

export function BookingsListClient({ rows }: { rows: ReadonlyArray<BookingListRow> }) {
  const [tab, setTab] = React.useState<TabKey>("upcoming");

  const filtered = rows.filter((r) => {
    if (tab === "upcoming") return UPCOMING_STATUSES.has(r.status);
    if (tab === "past") return PAST_STATUSES.has(r.status);
    return CANCELLED_STATUSES.has(r.status);
  });

  const tabs: Array<{ key: TabKey; label: string; count: number }> = [
    {
      key: "upcoming",
      label: "Upcoming",
      count: rows.filter((r) => UPCOMING_STATUSES.has(r.status)).length,
    },
    {
      key: "past",
      label: "Past",
      count: rows.filter((r) => PAST_STATUSES.has(r.status)).length,
    },
    {
      key: "cancelled",
      label: "Cancelled",
      count: rows.filter((r) => CANCELLED_STATUSES.has(r.status)).length,
    },
  ];

  const emptyCopy: Record<TabKey, string> = {
    upcoming: "You have no upcoming bookings yet.",
    past: "You have no completed bookings yet.",
    cancelled: "No cancelled or declined bookings.",
  };

  return (
    <div>
      {/* Tabs */}
      <div className="mb-6 flex flex-wrap gap-2">
        {tabs.map((t) => {
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`rounded-full px-4 py-2 text-[13px] font-semibold transition-colors ${
                active
                  ? "bg-leaf-900 text-cream"
                  : "border border-line-2 bg-surface text-ink-2 hover:bg-surface-2"
              }`}
            >
              {t.label} ({t.count})
            </button>
          );
        })}
      </div>

      {/* Rows */}
      {filtered.length === 0 ? (
        <div className="rounded-lg border border-dashed border-line-2 bg-surface px-8 py-14 text-center shadow-soft">
          <p className="font-serif text-[17px] font-semibold text-ink">{emptyCopy[tab]}</p>
          <p className="mt-1.5 text-[13.5px] text-mut">
            Browse verified providers across Greater Manchester to book a service.
          </p>
          <Link
            href="/services"
            className="mt-5 inline-flex rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-5 py-2.5 text-[13.5px] font-semibold text-gold-ink shadow-gold"
          >
            Browse services
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((row) => {
            const href =
              row.status === "vendor_complete"
                ? `/bookings/${encodeURIComponent(row.id)}/completion`
                : `/bookings/${encodeURIComponent(row.id)}`;
            return (
            <Link
              key={row.id}
              href={href}
              className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-line bg-surface p-5 shadow-soft transition-colors hover:border-leaf-500"
            >
              <div className="min-w-48 flex-1">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="font-serif text-[1.05rem] font-semibold text-ink">
                    {row.serviceTitle}
                  </h2>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold ${pillClass(
                      row.status,
                    )}`}
                  >
                    {statusLabel(row)}
                  </span>
                </div>
                <p className="mt-1 text-[13px] text-ink-2">{row.vendorName}</p>
                <p className="mt-0.5 text-[12.5px] text-mut">
                  {formatScheduled(row.scheduledAt)} UTC · {row.durationMinutes} mins
                </p>
              </div>
              <div className="text-right">
                <p className="font-serif text-[1.1rem] font-semibold text-ink">
                  {pence(row.customerTotalMinor)}
                </p>
                <p className="text-[12px] font-medium text-leaf-700">
                  {row.status === "vendor_complete" ? "Confirm completion →" : "View details →"}
                </p>
              </div>
            </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
