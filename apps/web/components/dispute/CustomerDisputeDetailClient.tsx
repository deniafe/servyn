"use client";

import * as React from "react";
import Link from "next/link";
import { FileText, Clock } from "lucide-react";
import type { DisputeWithBooking, Evidence } from "@servyn/domain-disputes";
import { WithdrawComplaintDialog } from "./WithdrawComplaintDialog";
import { SubmitEvidenceDialog } from "./SubmitEvidenceDialog";
import { RefundBreakdownSheet } from "./RefundBreakdownSheet";

interface Props {
  dispute: DisputeWithBooking;
  evidence: Evidence[];
  feeModel: "on_top" | "taken_out";
  vendorShareMinor?: number;
  platformFeeMinor?: number;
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

function formatDate(d: Date): string {
  return d.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function pence(minor: number): string {
  return `£${(minor / 100).toFixed(2)}`;
}

export function CustomerDisputeDetailClient({
  dispute,
  evidence,
  feeModel,
  vendorShareMinor = 0,
  platformFeeMinor = 0,
}: Props) {
  const [withdrawOpen, setWithdrawOpen] = React.useState(false);
  const [evidenceOpen, setEvidenceOpen] = React.useState(false);
  const [breakdownOpen, setBreakdownOpen] = React.useState(false);

  const pill = STATE_PILL[dispute.state] ?? { label: dispute.state, cls: "bg-line text-mut" };
  const isOpen = dispute.state === "open";
  const isActive = dispute.state === "open" || dispute.state === "under_review";
  const isResolved = dispute.state === "resolved_customer" || dispute.state === "resolved_vendor";

  return (
    <div className="mx-auto max-w-[700px] space-y-6">
      <div>
        <Link href="/disputes" className="text-[13px] font-medium text-leaf-700 hover:underline">
          ← Back to my disputes
        </Link>
        <div className="mt-3 flex items-start justify-between gap-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-gold-600">
              Dispute ref: {dispute.id as string}
            </p>
            <h1 className="mt-1 font-serif text-[1.6rem] font-semibold leading-tight text-ink">
              {dispute.serviceTitle}
            </h1>
            <p className="mt-1 text-[13.5px] text-ink-2">
              with {dispute.vendorName} · opened {formatDate(dispute.openedAt)}
            </p>
          </div>
          <span className={`mt-1 shrink-0 rounded-full px-3 py-1 text-[12px] font-semibold ${pill.cls}`}>
            {pill.label}
          </span>
        </div>
      </div>

      {/* Summary card */}
      <div className="rounded-lg border border-line bg-surface p-5 shadow-soft space-y-2.5 text-[13.5px]">
        <p className="text-[12px] font-semibold uppercase tracking-wide text-mut">What you reported</p>
        <p className="font-medium text-ink">{REASON_LABEL[dispute.reason] ?? dispute.reason}</p>
        <p className="leading-[1.6] text-ink-2">{dispute.description}</p>
        <div className="flex gap-3 pt-1">
          <Link
            href={`/bookings/${encodeURIComponent(dispute.bookingId as string)}`}
            className="text-[13px] font-medium text-leaf-700 hover:underline"
          >
            View booking →
          </Link>
        </div>
      </div>

      {/* Evidence list */}
      <div className="rounded-lg border border-line bg-surface p-5 shadow-soft">
        <p className="mb-3 font-serif text-[1.1rem] font-semibold text-ink">Evidence</p>
        {evidence.length === 0 ? (
          <p className="text-[13.5px] text-mut">No evidence submitted yet.</p>
        ) : (
          <div className="space-y-3">
            {evidence.map((ev) => (
              <div key={ev.id as string} className="rounded-md border border-line bg-surface-2 p-3.5 text-[13px]">
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="text-[11.5px] font-semibold uppercase tracking-wide text-mut">
                    {ev.kind === "text" ? "Statement" : "File"}
                  </span>
                  <span className="text-[12px] text-mut">
                    {formatDate(ev.createdAt)}
                  </span>
                </div>
                {ev.body ? (
                  <p className="leading-[1.6] text-ink-2">{ev.body}</p>
                ) : (
                  <p className="text-mut italic">Document submitted — available to our review team.</p>
                )}
              </div>
            ))}
          </div>
        )}

        {isActive && (
          <button
            type="button"
            onClick={() => setEvidenceOpen(true)}
            className="mt-4 inline-flex items-center gap-2 rounded-full border border-line-2 bg-surface-2 px-4 py-2 text-[13px] font-medium text-ink-2 hover:border-leaf-500 hover:text-ink active:scale-[0.97]"
          >
            <FileText className="size-3.5" aria-hidden="true" />
            Add evidence
          </button>
        )}
      </div>

      {/* Outcome panel */}
      {isResolved && (
        <div className={`rounded-lg border p-5 shadow-soft ${dispute.state === "resolved_customer" ? "border-leaf-200 bg-leaf-50" : "border-line bg-surface"}`}>
          <p className="font-serif text-[1.1rem] font-semibold text-ink">
            {dispute.state === "resolved_customer"
              ? "Resolved in your favour"
              : "Resolved — vendor's favour"}
          </p>
          <p className="mt-2 text-[13.5px] leading-[1.6] text-ink-2">
            {dispute.state === "resolved_customer"
              ? `Our review team found in your favour. A refund of ${pence(dispute.refundMinor ?? dispute.amountMinor)} has been issued to your original payment method (allow 5–10 business days).`
              : "Our review team found in the vendor's favour. The protected payment has been released to the vendor."}
          </p>
          {dispute.state === "resolved_customer" && dispute.refundMinor !== null && (
            <button
              type="button"
              onClick={() => setBreakdownOpen(true)}
              className="mt-3 text-[13px] font-medium text-leaf-700 hover:underline"
            >
              View refund breakdown →
            </button>
          )}
        </div>
      )}

      {/* Under review notice */}
      {dispute.state === "under_review" && (
        <div className="rounded-lg border border-sky bg-sky/10 p-4 text-[13.5px] text-ink-2">
          <p className="flex items-center gap-2 font-semibold text-ink">
            <Clock className="size-4 text-sky-d" aria-hidden="true" />
            Under review
          </p>
          <p className="mt-1">
            Our team is reviewing this dispute. We aim to respond within 2–3 business days. You can
            still submit additional evidence while the review is in progress.
          </p>
        </div>
      )}

      {/* Actions */}
      {isOpen && (
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => setWithdrawOpen(true)}
            className="rounded-full border border-line-2 bg-surface-2 px-5 py-2.5 text-[13.5px] font-medium text-ink-2 hover:border-blush-d hover:text-blush-d active:scale-[0.97]"
          >
            Withdraw complaint
          </button>
        </div>
      )}

      <WithdrawComplaintDialog
        open={withdrawOpen}
        onOpenChange={setWithdrawOpen}
        disputeId={dispute.id as string}
        bookingId={dispute.bookingId as string}
      />
      <SubmitEvidenceDialog
        open={evidenceOpen}
        onOpenChange={setEvidenceOpen}
        disputeId={dispute.id as string}
      />
      <RefundBreakdownSheet
        open={breakdownOpen}
        onOpenChange={setBreakdownOpen}
        amountMinor={dispute.amountMinor}
        vendorShareMinor={vendorShareMinor}
        platformFeeMinor={platformFeeMinor}
        outcome={dispute.state === "resolved_vendor" ? "vendor_favour" : dispute.refundMinor !== null && dispute.refundMinor < dispute.amountMinor ? "partial" : "customer_favour"}
        refundMinor={dispute.refundMinor ?? dispute.amountMinor}
        transferMinor={dispute.transferMinor ?? 0}
        feeModel={feeModel}
      />
    </div>
  );
}
