"use client";

import * as React from "react";
import Link from "next/link";
import { FileQuestion } from "lucide-react";
import type { DisputeWithBooking } from "@servyn/domain-disputes";

interface Props {
  disputes: DisputeWithBooking[];
  basePath: string; // "/disputes" for customer, "/vendor/disputes" for vendor
}

const STATE_PILL: Record<string, { label: string; cls: string }> = {
  open: { label: "Open", cls: "bg-gold-100 text-butter-d" },
  under_review: { label: "Under review", cls: "bg-sky text-sky-d" },
  resolved_customer: { label: "Resolved — refund issued", cls: "bg-mint text-mint-d" },
  resolved_vendor: { label: "Resolved — no refund", cls: "bg-line text-mut" },
  closed: { label: "Closed", cls: "bg-line text-mut" },
};

const REASON_LABEL: Record<string, string> = {
  service_not_delivered: "Service not delivered",
  quality_issue: "Quality issue",
  no_show: "No-show",
  unauthorised_charge: "Unauthorised charge",
  other: "Other",
};

function pence(minor: number): string {
  return `£${(minor / 100).toFixed(2)}`;
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function DisputesListClient({ disputes, basePath }: Props) {
  if (disputes.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-lg border border-line bg-surface py-16 shadow-soft">
        <FileQuestion className="mb-3 size-10 text-mut" aria-hidden="true" />
        <p className="font-serif text-[1.1rem] font-semibold text-ink">No disputes</p>
        <p className="mt-1 text-[13.5px] text-mut">
          {basePath.startsWith("/vendor")
            ? "No disputes have been raised on your bookings."
            : "You haven't opened any disputes."}
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-line bg-surface shadow-soft">
      <div className="hidden grid-cols-[1fr_1fr_1fr_auto_auto] gap-4 border-b border-line px-5 py-3 text-[11.5px] font-semibold uppercase tracking-wide text-mut sm:grid">
        <span>Service</span>
        <span>Reason</span>
        <span>Opened</span>
        <span>Amount</span>
        <span>Status</span>
      </div>

      {disputes.map((d) => {
        const pill = STATE_PILL[d.state] ?? { label: d.state, cls: "bg-line text-mut" };
        return (
          <Link
            key={d.id as string}
            href={`${basePath}/${d.id as string}`}
            className="block border-b border-line last:border-0 hover:bg-surface-2"
          >
            <div className="grid grid-cols-1 gap-1 px-5 py-4 sm:grid-cols-[1fr_1fr_1fr_auto_auto] sm:items-center sm:gap-4">
              <div>
                <p className="font-medium text-ink text-[13.5px] truncate">{d.serviceTitle}</p>
                <p className="text-[12px] text-mut">{d.vendorName}</p>
              </div>
              <p className="text-[13px] text-ink-2">{REASON_LABEL[d.reason] ?? d.reason}</p>
              <p className="text-[13px] text-mut">{formatDate(d.openedAt.toISOString())}</p>
              <p className="font-serif font-semibold text-ink text-[14px]">{pence(d.amountMinor)}</p>
              <span
                className={`inline-block rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${pill.cls}`}
              >
                {pill.label}
              </span>
            </div>
          </Link>
        );
      })}
    </div>
  );
}
