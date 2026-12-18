"use client";

import * as React from "react";
import Link from "next/link";
import { FileQuestion } from "lucide-react";

interface DisputeRow {
  id: string;
  bookingId: string;
  reason: string;
  state: string;
  serviceTitle: string;
  vendorName: string;
  customerName: string;
  amountMinor: number;
  openedAt: string;
  ageHours: number;
  paymentState: string | null;
}

interface Props {
  disputes: DisputeRow[];
}

const STATE_FILTERS = [
  { value: "all", label: "All" },
  { value: "open", label: "Open" },
  { value: "under_review", label: "Under review" },
  { value: "resolved_customer", label: "Resolved (customer)" },
  { value: "resolved_vendor", label: "Resolved (vendor)" },
  { value: "closed", label: "Closed" },
] as const;

const STATE_PILL: Record<string, { label: string; cls: string }> = {
  open: { label: "Open", cls: "bg-gold-100 text-butter-d" },
  under_review: { label: "Under review", cls: "bg-sky text-sky-d" },
  resolved_customer: { label: "Resolved (customer)", cls: "bg-mint text-mint-d" },
  resolved_vendor: { label: "Resolved (vendor)", cls: "bg-line text-mut" },
  closed: { label: "Closed", cls: "bg-line text-mut" },
};

const REASON_LABEL: Record<string, string> = {
  service_not_delivered: "Not delivered",
  quality_issue: "Quality",
  no_show: "No-show",
  unauthorised_charge: "Charge",
  other: "Other",
};

function pence(minor: number): string {
  return `£${(minor / 100).toFixed(2)}`;
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", {
    timeZone: "Europe/London",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function AdminDisputeListClient({ disputes }: Props) {
  const [filter, setFilter] = React.useState<string>("all");
  const now = React.useSyncExternalStore(
    () => () => {},
    () => Math.floor(Date.now() / 60_000) * 60_000,
    () => null,
  );

  const filtered = filter === "all" ? disputes : disputes.filter((d) => d.state === filter);

  return (
    <div className="space-y-4">
      {/* Filter pills */}
      <div className="flex flex-wrap gap-2">
        {STATE_FILTERS.map((f) => (
          <button
            key={f.value}
            type="button"
            onClick={() => setFilter(f.value)}
            className={
              filter === f.value
                ? "rounded-full bg-leaf-900 px-3 py-1 text-[13px] font-medium text-cream"
                : "rounded-full border border-line-2 bg-surface-2 px-3 py-1 text-[13px] text-ink-2 hover:border-leaf-500"
            }
          >
            {f.label}
            <span className="ml-1.5 text-[11px] opacity-70">
              {f.value === "all" ? disputes.length : disputes.filter((d) => d.state === f.value).length}
            </span>
          </button>
        ))}
      </div>

      {/* Table */}
      {filtered.length === 0 ? (
        <div className="flex flex-col items-center rounded-lg border border-line bg-surface py-16 shadow-soft">
          <FileQuestion className="mb-3 size-9 text-mut" aria-hidden="true" />
          <p className="font-serif text-[1.05rem] font-semibold text-ink">No disputes</p>
          <p className="mt-1 text-[13px] text-mut">No cases match this filter.</p>
        </div>
      ) : (
        <div className="rounded-lg border border-line bg-surface shadow-soft overflow-x-auto">
          <table className="w-full text-[13.5px]">
            <thead>
              <tr className="border-b border-line text-left">
                <th className="px-4 py-3 text-[11.5px] font-semibold uppercase tracking-wide text-mut">Service</th>
                <th className="px-4 py-3 text-[11.5px] font-semibold uppercase tracking-wide text-mut">Customer</th>
                <th className="px-4 py-3 text-[11.5px] font-semibold uppercase tracking-wide text-mut">Reason</th>
                <th className="px-4 py-3 text-[11.5px] font-semibold uppercase tracking-wide text-mut">Amount</th>
                <th className="px-4 py-3 text-[11.5px] font-semibold uppercase tracking-wide text-mut">Opened</th>
                <th className="px-4 py-3 text-[11.5px] font-semibold uppercase tracking-wide text-mut">Age</th>
                <th className="px-4 py-3 text-[11.5px] font-semibold uppercase tracking-wide text-mut">Status</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((d) => {
                const pill = STATE_PILL[d.state] ?? { label: d.state, cls: "bg-line text-mut" };
                const ageHours =
                  now !== null
                    ? Math.floor((now - new Date(d.openedAt).getTime()) / 3_600_000)
                    : null;
                const urgent =
                  (d.state === "open" || d.state === "under_review") &&
                  ageHours !== null &&
                  ageHours > 48;
                return (
                  <tr
                    key={d.id}
                    className={`border-b border-line last:border-0 hover:bg-surface-2 ${urgent ? "bg-gold-50/50" : ""}`}
                  >
                    <td className="px-4 py-3">
                      <Link href={`/admin/disputes/${d.id}`} className="font-medium text-ink hover:underline">
                        {d.serviceTitle}
                      </Link>
                      <p className="text-[12px] text-mut">{d.vendorName}</p>
                    </td>
                    <td className="px-4 py-3 text-ink-2">{d.customerName}</td>
                    <td className="px-4 py-3 text-ink-2">{REASON_LABEL[d.reason] ?? d.reason}</td>
                    <td className="px-4 py-3 font-serif font-semibold text-ink">{pence(d.amountMinor)}</td>
                    <td className="px-4 py-3 text-mut" suppressHydrationWarning>
                      {formatDate(d.openedAt)}
                    </td>
                    <td className={`px-4 py-3 ${urgent ? "font-semibold text-gold-600" : "text-mut"}`}>
                      {ageHours !== null ? `${ageHours}h` : "—"}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${pill.cls}`}>
                        {pill.label}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
