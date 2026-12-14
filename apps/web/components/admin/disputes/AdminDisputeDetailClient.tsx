"use client";

import * as React from "react";
import Link from "next/link";
import { ShieldCheck, ExternalLink, Sparkles, Copy, Check } from "lucide-react";
import { StatusTimeline } from "@/components/booking/StatusTimeline";
import { AdminResolveDialog } from "./AdminResolveDialog";
import { extractApiError } from "@/components/admin/admin-fetch";

interface DisputeAiSummary {
  neutralSummary: string;
  customerPosition: string;
  vendorPosition: string;
  keyTimelinePoints: string[];
  missingEvidence: string[];
  recommendedOutcome: "full_refund" | "partial_refund" | "release_to_vendor" | "request_more_evidence";
  rationale: string;
  draftResolutionNote: string;
}

interface BookingEvent {
  id: string;
  status: string;
  actorId: string;
  at: number; // epoch-ms
  reason: string | null;
}

interface EvidenceItem {
  id: string;
  kind: string;
  body: string | null;
  objectKey: string | null;
  submittedBy: string;
  createdAt: string;
}

interface PaymentInfo {
  id: string;
  state: string;
  amountMinor: number;
  vendorShareMinor: number;
  stripePaymentIntentId: string | null;
}

interface Props {
  id: string;
  bookingId: string;
  reason: string;
  description: string;
  state: string;
  openedAt: string;
  resolvedAt: string | null;
  reasonCode: string | null;
  adminNote: string | null;
  refundMinor: number | null;
  transferMinor: number | null;
  serviceTitle: string;
  vendorName: string;
  customerName: string;
  amountMinor: number;
  scheduledAt: string;
  payment: PaymentInfo | null;
  vendorStripeAccountId: string | null;
  evidence: EvidenceItem[];
  bookingEvents: BookingEvent[];
}

const STATE_PILL: Record<string, { label: string; cls: string }> = {
  open: { label: "Open", cls: "bg-gold-100 text-butter-d" },
  under_review: { label: "Under review", cls: "bg-sky text-sky-d" },
  resolved_customer: { label: "Resolved — customer", cls: "bg-mint text-mint-d" },
  resolved_vendor: { label: "Resolved — vendor", cls: "bg-line text-mut" },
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
    day: "numeric", month: "short", year: "numeric",
    hour: "2-digit", minute: "2-digit",
  });
}

export function AdminDisputeDetailClient(props: Props) {
  const [resolveOpen, setResolveOpen] = React.useState(false);
  const [escalating, setEscalating] = React.useState(false);
  const [escalateError, setEscalateError] = React.useState<string | null>(null);
  const [aiSummary, setAiSummary] = React.useState<DisputeAiSummary | null>(null);
  const [aiLoading, setAiLoading] = React.useState(false);
  const [aiError, setAiError] = React.useState<string | null>(null);
  const [copiedNote, setCopiedNote] = React.useState(false);

  async function handleGenerateAiSummary() {
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await fetch("/api/v1/admin/ai/dispute-summary", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ disputeId: props.id }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        data?: DisputeAiSummary;
        error?: { message?: string };
      };
      if (!res.ok || !json.ok || !json.data) {
        throw new Error(extractApiError(json, "Could not summarize dispute."));
      }
      setAiSummary(json.data);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : "Could not summarize dispute.");
    } finally {
      setAiLoading(false);
    }
  }

  async function handleCopyDraftNote() {
    if (!aiSummary) return;
    try {
      await navigator.clipboard.writeText(aiSummary.draftResolutionNote);
      setCopiedNote(true);
      setTimeout(() => setCopiedNote(false), 2000);
    } catch {
      setAiError("Could not copy draft note to clipboard.");
    }
  }

  const isResolvable = props.state === "open" || props.state === "under_review";
  const pill = STATE_PILL[props.state] ?? { label: props.state, cls: "bg-line text-mut" };

  async function handleEscalate() {
    setEscalating(true);
    setEscalateError(null);
    try {
      const res = await fetch(`/api/v1/admin/disputes/${props.id}/escalate`, { method: "POST" });
      const json = await res.json() as { ok: boolean; error?: { message: string } };
      if (!json.ok) {
        setEscalateError(json.error?.message ?? "Escalation failed.");
        return;
      }
      window.location.reload();
    } catch {
      setEscalateError("Something went wrong.");
    } finally {
      setEscalating(false);
    }
  }

  async function handleViewFile(evidenceId: string) {
    try {
      const res = await fetch(`/api/v1/admin/disputes/${props.id}/evidence/${evidenceId}/url`);
      const json = await res.json() as { ok: boolean; data?: { url: string }; error?: { message: string } };
      if (!json.ok || !json.data) {
        alert(json.error?.message ?? "Could not generate file URL.");
        return;
      }
      window.open(json.data.url, "_blank", "noopener");
    } catch {
      alert("Something went wrong.");
    }
  }

  return (
    <div className="mx-auto max-w-[820px] space-y-6">
      <div>
        <Link href="/admin/disputes" className="text-[13px] font-medium text-leaf-700 hover:underline">
          ← Back to disputes
        </Link>
        <div className="mt-3 flex items-start justify-between gap-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-gold-600">
              Admin console · Case {props.id}
            </p>
            <h1 className="mt-1 font-serif text-[1.6rem] font-semibold leading-tight text-ink">
              {props.serviceTitle}
            </h1>
            <p className="mt-1 text-[13.5px] text-ink-2">
              {props.customerName} vs {props.vendorName} · opened {formatDate(props.openedAt)}
            </p>
          </div>
          <span className={`mt-1 shrink-0 rounded-full px-3 py-1 text-[12px] font-semibold ${pill.cls}`}>
            {pill.label}
          </span>
        </div>
      </div>

      {/* Case summary */}
      <div className="rounded-lg border border-line bg-surface p-5 shadow-soft space-y-3 text-[13.5px]">
        <p className="font-serif text-[1.1rem] font-semibold text-ink">Case summary</p>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <p className="text-[12px] font-semibold uppercase tracking-wide text-mut">Reason</p>
            <p className="mt-0.5 text-ink">{REASON_LABEL[props.reason] ?? props.reason}</p>
          </div>
          <div>
            <p className="text-[12px] font-semibold uppercase tracking-wide text-mut">Amount held</p>
            <p className="mt-0.5 font-serif font-semibold text-ink">{pence(props.amountMinor)}</p>
          </div>
          <div className="col-span-2">
            <p className="text-[12px] font-semibold uppercase tracking-wide text-mut">Customer description</p>
            <p className="mt-0.5 leading-[1.6] text-ink-2">{props.description}</p>
          </div>
        </div>
        <div className="flex gap-3 pt-1">
          <Link
            href={`/bookings/${encodeURIComponent(props.bookingId)}`}
            className="text-[13px] font-medium text-leaf-700 hover:underline"
          >
            View booking →
          </Link>
        </div>
        {props.reasonCode && (
          <div className="rounded-md border border-line bg-surface-2 px-3 py-2 text-[13px]">
            <span className="text-mut">Resolution reason: </span>
            <span className="font-medium text-ink">{props.reasonCode}</span>
            {props.adminNote && <p className="mt-1 text-ink-2">{props.adminNote}</p>}
          </div>
        )}
      </div>

      {/* Payment status */}
      {props.payment && (
        <div className="rounded-lg border border-line bg-surface p-5 shadow-soft space-y-2.5 text-[13.5px]">
          <p className="font-serif text-[1.1rem] font-semibold text-ink">Payment status</p>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <p className="text-[12px] font-semibold uppercase tracking-wide text-mut">State</p>
              <p className="mt-0.5 font-medium text-ink">{props.payment.state}</p>
            </div>
            <div>
              <p className="text-[12px] font-semibold uppercase tracking-wide text-mut">Amount</p>
              <p className="mt-0.5 font-serif font-semibold text-ink">{pence(props.payment.amountMinor)}</p>
            </div>
            {props.payment.stripePaymentIntentId && (
              <div className="col-span-2">
                <p className="text-[12px] font-semibold uppercase tracking-wide text-mut">Stripe PI</p>
                <p className="mt-0.5 text-[12.5px] text-ink-2 break-all">{props.payment.stripePaymentIntentId}</p>
              </div>
            )}
          </div>
          {props.refundMinor !== null && (
            <p className="text-[13px] text-ink-2">
              Refund to customer: <span className="font-medium text-ink">{pence(props.refundMinor)}</span>
              {props.transferMinor !== null && (
                <> · Vendor release: <span className="font-medium text-ink">{pence(props.transferMinor)}</span></>
              )}
            </p>
          )}
        </div>
      )}

      {/* Evidence */}
      <div className="rounded-lg border border-line bg-surface p-5 shadow-soft">
        <p className="mb-3 font-serif text-[1.1rem] font-semibold text-ink">Evidence</p>
        {props.evidence.length === 0 ? (
          <p className="text-[13.5px] text-mut">No evidence submitted.</p>
        ) : (
          <div className="space-y-3">
            {props.evidence.map((ev) => (
              <div key={ev.id} className="rounded-md border border-line bg-surface-2 p-3.5 text-[13px]">
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="text-[11.5px] font-semibold uppercase tracking-wide text-mut">
                    {ev.kind} · {ev.submittedBy.slice(0, 12)}…
                  </span>
                  <span className="text-[12px] text-mut">{formatDate(ev.createdAt)}</span>
                </div>
                {ev.body ? (
                  <p className="leading-[1.6] text-ink-2">{ev.body}</p>
                ) : ev.objectKey ? (
                  <button
                    type="button"
                    onClick={() => handleViewFile(ev.id)}
                    className="inline-flex items-center gap-1.5 text-[13px] font-medium text-leaf-700 hover:underline"
                  >
                    <ExternalLink className="size-3.5" aria-hidden="true" />
                    View file
                  </button>
                ) : (
                  <p className="text-mut italic">No content.</p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Booking timeline */}
      <div className="rounded-lg border border-line bg-surface p-5 shadow-soft">
        <p className="mb-4 font-serif text-[1.1rem] font-semibold text-ink">Booking timeline</p>
        <StatusTimeline
          events={props.bookingEvents.map((e) => ({
            id: e.id,
            status: e.status,
            actorId: e.actorId,
            at: e.at,
            reason: e.reason ?? null,
            proposedAt: null,
            capturedVia: null,
          }))}
          currentStatus={props.bookingEvents[props.bookingEvents.length - 1]?.status ?? ""}
          customerId=""
        />
      </div>

      {/* AI Case Summary (human-in-the-loop) */}
      <div className="rounded-lg border border-line bg-surface p-5 shadow-soft">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Sparkles className="size-4 text-gold-600" aria-hidden="true" />
            <p className="font-serif text-[1.1rem] font-semibold text-ink">AI case brief</p>
          </div>
          <button
            type="button"
            onClick={handleGenerateAiSummary}
            disabled={aiLoading}
            className="rounded-full border border-line-2 bg-surface-2 px-3.5 py-1.5 text-[12.5px] font-medium text-ink-2 hover:bg-surface hover:text-ink disabled:opacity-50"
          >
            {aiLoading ? "Summarizing…" : aiSummary ? "Regenerate brief" : "Summarize case with AI"}
          </button>
        </div>
        {aiError && (
          <p className="mt-3 rounded-md bg-blush px-3 py-2 text-[12.5px] text-blush-d" role="alert">
            {aiError}
          </p>
        )}
        {aiSummary && (
          <div className="mt-4 space-y-3 rounded-md border border-line bg-surface-2 p-4 text-[13px]">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-butter px-2.5 py-0.5 text-[11px] font-semibold uppercase text-butter-d">
                Recommended: {aiSummary.recommendedOutcome.replace(/_/g, " ")}
              </span>
            </div>
            <p className="font-medium text-ink">{aiSummary.neutralSummary}</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-md border border-line bg-surface p-3">
                <p className="text-[11px] font-bold uppercase tracking-wide text-mut">
                  Customer position
                </p>
                <p className="mt-1 text-ink-2">{aiSummary.customerPosition}</p>
              </div>
              <div className="rounded-md border border-line bg-surface p-3">
                <p className="text-[11px] font-bold uppercase tracking-wide text-mut">
                  Vendor position
                </p>
                <p className="mt-1 text-ink-2">{aiSummary.vendorPosition}</p>
              </div>
            </div>
            <p className="text-ink-2">
              <span className="font-semibold text-ink">Rationale:</span> {aiSummary.rationale}
            </p>
            {aiSummary.missingEvidence.length > 0 && (
              <div>
                <p className="text-[11.5px] font-semibold text-mut">Missing / helpful evidence:</p>
                <ul className="mt-1 list-disc pl-5 text-[12.5px] text-mut">
                  {aiSummary.missingEvidence.map((m, idx) => (
                    <li key={idx}>{m}</li>
                  ))}
                </ul>
              </div>
            )}
            <div className="rounded-md border border-line bg-surface p-3">
              <div className="mb-1 flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wide text-mut">
                  Draft resolution note
                </span>
                <button
                  type="button"
                  onClick={handleCopyDraftNote}
                  className="inline-flex items-center gap-1 text-[12px] font-semibold text-leaf-700 hover:text-leaf-900"
                >
                  {copiedNote ? (
                    <>
                      <Check className="size-3.5" aria-hidden="true" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="size-3.5" aria-hidden="true" />
                      Copy note
                    </>
                  )}
                </button>
              </div>
              <p className="text-ink-2">{aiSummary.draftResolutionNote}</p>
            </div>
          </div>
        )}
      </div>

      {/* Resolution actions */}
      {isResolvable && (
        <div className="rounded-lg border border-line bg-surface p-5 shadow-soft">
          <p className="mb-3 font-serif text-[1.1rem] font-semibold text-ink">Admin actions</p>
          <div className="flex flex-wrap gap-3">
            {props.state === "open" && (
              <button
                type="button"
                disabled={escalating}
                onClick={handleEscalate}
                className="rounded-full border border-line-2 bg-surface-2 px-5 py-2.5 text-[13.5px] font-medium text-ink-2 hover:border-sky hover:text-sky-d active:scale-[0.97] disabled:opacity-50"
              >
                {escalating ? "Escalating…" : "Escalate to under review"}
              </button>
            )}
            <button
              type="button"
              onClick={() => setResolveOpen(true)}
              className="inline-flex items-center gap-2 rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-5 py-2.5 text-[13.5px] font-semibold text-gold-ink shadow-gold active:scale-[0.97]"
            >
              <ShieldCheck className="size-4" aria-hidden="true" />
              Resolve dispute
            </button>
          </div>
          {escalateError && <p className="mt-2.5 text-[13px] text-blush-d">{escalateError}</p>}
        </div>
      )}

      <AdminResolveDialog
        open={resolveOpen}
        onOpenChange={setResolveOpen}
        disputeId={props.id}
        amountMinor={props.amountMinor}
      />
    </div>
  );
}
