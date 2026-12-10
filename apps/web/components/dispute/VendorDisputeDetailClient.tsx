"use client";

import * as React from "react";
import Link from "next/link";
import { Clock } from "lucide-react";
import type { DisputeWithBooking, Evidence } from "@servyn/domain-disputes";
import { RespondToDisputeDialog } from "./RespondToDisputeDialog";
import { AcceptRefundDialog } from "./AcceptRefundDialog";
import { SubmitEvidenceDialog } from "./SubmitEvidenceDialog";

interface Props {
  dispute: DisputeWithBooking;
  evidence: Evidence[];
}

const STATE_PILL: Record<string, { label: string; cls: string }> = {
  open: { label: "Open", cls: "bg-gold-100 text-butter-d" },
  under_review: { label: "Under review", cls: "bg-sky text-sky-d" },
  resolved_customer: { label: "Resolved — refund issued", cls: "bg-mint text-mint-d" },
  resolved_vendor: { label: "Resolved — in your favour", cls: "bg-line text-mut" },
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

export function VendorDisputeDetailClient({ dispute, evidence }: Props) {
  const [respondOpen, setRespondOpen] = React.useState(false);
  const [acceptOpen, setAcceptOpen] = React.useState(false);
  const [evidenceOpen, setEvidenceOpen] = React.useState(false);

  const pill = STATE_PILL[dispute.state] ?? { label: dispute.state, cls: "bg-line text-mut" };
  const isOpen = dispute.state === "open";
  const canAcceptRefund = dispute.state === "open" || dispute.state === "under_review";
  const isActive = dispute.state === "open" || dispute.state === "under_review";
  const isResolved = dispute.state === "resolved_customer" || dispute.state === "resolved_vendor";

  return (
    <div className="mx-auto max-w-[700px] space-y-6">
      <div>
        <Link href="/vendor/disputes" className="text-[13px] font-medium text-leaf-700 hover:underline">
          ← Back to disputes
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
              Raised by {dispute.customerName} · opened {formatDate(dispute.openedAt)}
            </p>
          </div>
          <span className={`mt-1 shrink-0 rounded-full px-3 py-1 text-[12px] font-semibold ${pill.cls}`}>
            {pill.label}
          </span>
        </div>
      </div>

      {/* Customer complaint */}
      <div className="rounded-lg border border-line bg-surface p-5 shadow-soft space-y-2.5 text-[13.5px]">
        <p className="text-[12px] font-semibold uppercase tracking-wide text-mut">Customer complaint</p>
        <p className="font-medium text-ink">{REASON_LABEL[dispute.reason] ?? dispute.reason}</p>
        <p className="leading-[1.6] text-ink-2">{dispute.description}</p>
        <div className="pt-1">
          <Link
            href={`/vendor/vendor/requests`}
            className="text-[13px] font-medium text-leaf-700 hover:underline"
          >
            View booking requests →
          </Link>
        </div>
      </div>

      {/* Evidence */}
      <div className="rounded-lg border border-line bg-surface p-5 shadow-soft">
        <p className="mb-3 font-serif text-[1.1rem] font-semibold text-ink">Evidence</p>
        {evidence.length === 0 ? (
          <p className="text-[13.5px] text-mut">No evidence has been submitted yet.</p>
        ) : (
          <div className="space-y-3">
            {evidence.map((ev) => (
              <div key={ev.id as string} className="rounded-md border border-line bg-surface-2 p-3.5 text-[13px]">
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="text-[11.5px] font-semibold uppercase tracking-wide text-mut">
                    {ev.kind === "text" ? "Statement" : "File"}
                  </span>
                  <span className="text-[12px] text-mut">{formatDate(ev.createdAt)}</span>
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
            Add evidence
          </button>
        )}
      </div>

      {/* Outcome */}
      {isResolved && (
        <div className={`rounded-lg border p-5 shadow-soft ${dispute.state === "resolved_vendor" ? "border-leaf-200 bg-leaf-50" : "border-line bg-surface"}`}>
          <p className="font-serif text-[1.1rem] font-semibold text-ink">
            {dispute.state === "resolved_vendor" ? "Resolved in your favour" : "Resolved — refund issued to customer"}
          </p>
          <p className="mt-2 text-[13.5px] leading-[1.6] text-ink-2">
            {dispute.state === "resolved_vendor"
              ? `Our review team found in your favour. The protected payment (${pence(dispute.transferMinor ?? 0)}) has been released to your Stripe account.`
              : `Our review team found in the customer's favour. A refund of ${pence(dispute.refundMinor ?? dispute.amountMinor)} has been issued to the customer.`}
          </p>
        </div>
      )}

      {dispute.state === "under_review" && (
        <div className="rounded-lg border border-sky bg-sky/10 p-4 text-[13.5px] text-ink-2">
          <p className="flex items-center gap-2 font-semibold text-ink">
            <Clock className="size-4 text-sky-d" aria-hidden="true" />
            Under review
          </p>
          <p className="mt-1">Our team is reviewing this dispute. We aim to respond within 2–3 business days.</p>
        </div>
      )}

      {/* Actions */}
      {(isOpen || canAcceptRefund) && (
        <div className="flex flex-wrap gap-3">
          {isOpen && (
            <button
              type="button"
              onClick={() => setRespondOpen(true)}
              className="rounded-full bg-leaf-800 px-5 py-2.5 text-[13.5px] font-semibold text-cream hover:bg-leaf-700 active:scale-[0.97]"
            >
              Respond to dispute
            </button>
          )}
          {canAcceptRefund && (
            <button
              type="button"
              onClick={() => setAcceptOpen(true)}
              className="rounded-full border border-line-2 bg-surface-2 px-5 py-2.5 text-[13.5px] font-medium text-ink-2 hover:border-blush-d hover:text-blush-d active:scale-[0.97]"
            >
              Accept refund to customer
            </button>
          )}
        </div>
      )}

      <RespondToDisputeDialog
        open={respondOpen}
        onOpenChange={setRespondOpen}
        disputeId={dispute.id as string}
      />
      <AcceptRefundDialog
        open={acceptOpen}
        onOpenChange={setAcceptOpen}
        disputeId={dispute.id as string}
        amountMinor={dispute.amountMinor}
      />
      <SubmitEvidenceDialog
        open={evidenceOpen}
        onOpenChange={setEvidenceOpen}
        disputeId={dispute.id as string}
      />
    </div>
  );
}
