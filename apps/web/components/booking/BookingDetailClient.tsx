"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Calendar, CreditCard, Flag, RefreshCw, ShieldCheck, XCircle } from "lucide-react";
import { bookingAction, payBookingAction } from "@/app/(customer)/bookings/actions";
import { CancelDialog } from "./CancelDialog";
import { RescheduleSheet } from "./RescheduleSheet";
import { ConfirmCompleteDialog } from "./ConfirmCompleteDialog";
import { RebookQuickConfirmSheet } from "./RebookQuickConfirmSheet";
import { ReportProblemDialog } from "./ReportProblemDialog";
import { ReportOrBlockDialog } from "./ReportOrBlockDialog";
import { AddToCalendarPopover } from "./AddToCalendarPopover";
import { ChildcareBookingBadge } from "./ChildcareBookingBadge";
import { BookingStripePaymentPanel } from "./BookingStripePaymentPanel";
import Link from "next/link";

export interface BookingDetailClientProps {
  bookingId: string;
  serviceId: string;
  serviceTitle: string;
  vendorName: string;
  scheduledAtIso: string;
  durationMinutes: number;
  status: string;
  protectedPaymentsEnabled?: boolean;
  testPaymentsEnabled: boolean;
  customerTotalMinor?: number;
  outstandingProposal: string | null;
  proposalFromCounterparty: boolean;
  /** True when booking.childcareDetails is non-null (enhanced-tier childcare booking) */
  isChildcareBooking?: boolean;
}

const CANCELLABLE = new Set(["requested", "accepted", "confirmed", "in_progress"]);
const RESCHEDULABLE = new Set(["requested", "accepted", "confirmed"]);

export function BookingDetailClient(props: BookingDetailClientProps) {
  const router = useRouter();
  const [cancelOpen, setCancelOpen] = React.useState(false);
  const [rescheduleOpen, setRescheduleOpen] = React.useState(false);
  const [completeOpen, setCompleteOpen] = React.useState(false);
  const [rebookOpen, setRebookOpen] = React.useState(false);
  const [reportOpen, setReportOpen] = React.useState(false);
  const [problemOpen, setProblemOpen] = React.useState(false);
  const [payPanelOpen, setPayPanelOpen] = React.useState(false);
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const amountLabel =
    props.customerTotalMinor !== undefined
      ? `£${(props.customerTotalMinor / 100).toFixed(2)}`
      : "now";
  async function handlePayTest() {
    setPending(true);
    setError(null);
    const res = await payBookingAction(props.bookingId);
    setPending(false);
    if (!res.ok) {
      setError(res.error.message);
      return;
    }
    router.push(`/bookings/${encodeURIComponent(props.bookingId)}/confirmation`);
  }

  async function handleAcceptReschedule() {
    if (!props.outstandingProposal) return;
    setPending(true);
    setError(null);
    const res = await bookingAction(props.bookingId, {
      action: "reschedule_confirm",
      newScheduledAt: props.outstandingProposal,
    });
    setPending(false);
    if (!res.ok) {
      setError(res.error.message);
      return;
    }
    router.refresh();
  }

  return (
    <div className="space-y-4">
      {props.isChildcareBooking && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <ChildcareBookingBadge />
          <Link
            href={`/report/safeguarding?bookingId=${encodeURIComponent(props.bookingId)}`}
            className="text-[12.5px] font-medium text-mut hover:text-blush-d"
          >
            Report a safeguarding concern
          </Link>
        </div>
      )}
      {props.outstandingProposal && (
        <div className="rounded-lg border border-gold-300 bg-gold-50 p-4 text-[13.5px] text-ink-2">
          <p className="font-semibold text-ink">
            Reschedule proposed:{" "}
            {new Date(props.outstandingProposal).toLocaleString("en-GB", {
              weekday: "short",
              day: "numeric",
              month: "short",
              year: "numeric",
              hour: "2-digit",
              minute: "2-digit",
              timeZone: "UTC",
            })}{" "}
            UTC
          </p>
          {props.proposalFromCounterparty ? (
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={pending}
                onClick={handleAcceptReschedule}
                className="rounded-full bg-leaf-800 px-4 py-2 text-[13px] font-semibold text-cream hover:bg-leaf-700 disabled:opacity-50"
              >
                {pending ? "Confirming…" : "Confirm new time"}
              </button>
            </div>
          ) : (
            <p className="mt-1 text-[12.5px] text-mut">
              Waiting for {props.vendorName} to confirm this time.
            </p>
          )}
        </div>
      )}

      {error && <p className="text-[13px] text-blush-d">{error}</p>}

      {props.status === "accepted" && props.protectedPaymentsEnabled && payPanelOpen && (
        <BookingStripePaymentPanel
          bookingId={props.bookingId}
          amountLabel={amountLabel}
          onClose={() => setPayPanelOpen(false)}
        />
      )}

      <div className="flex flex-wrap items-center gap-3">
        {props.status === "accepted" && (
          <>
            {props.protectedPaymentsEnabled ? (
              <button
                type="button"
                disabled={pending}
                onClick={() => setPayPanelOpen((v) => !v)}
                className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-5 py-2.5 text-[13.5px] font-semibold text-gold-ink shadow-gold active:scale-[0.97] disabled:opacity-50"
              >
                <CreditCard className="size-4" aria-hidden="true" />
                {payPanelOpen ? "Hide card form" : `Pay ${amountLabel}`}
              </button>
            ) : props.testPaymentsEnabled ? (
              <button
                type="button"
                disabled={pending}
                onClick={handlePayTest}
                className="inline-flex items-center gap-2 rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-5 py-2.5 text-[13.5px] font-semibold text-gold-ink shadow-gold active:scale-[0.97] disabled:opacity-50"
              >
                <CreditCard className="size-4" aria-hidden="true" />
                {pending ? "Processing…" : "Pay (test)"}
              </button>
            ) : (
              <span className="rounded-full border border-line-2 bg-surface-2 px-4 py-2 text-[13px] text-mut">
                Card payments are not enabled yet
              </span>
            )}
          </>
        )}

        {props.status === "vendor_complete" && (
          <>
            <button
              type="button"
              onClick={() => setCompleteOpen(true)}
              className="inline-flex items-center gap-2 rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-5 py-2.5 text-[13.5px] font-semibold text-gold-ink shadow-gold active:scale-[0.97]"
            >
              <ShieldCheck className="size-4" aria-hidden="true" />
              Confirm service complete
            </button>
            <button
              type="button"
              onClick={() => setProblemOpen(true)}
              className="inline-flex items-center gap-2 rounded-full border border-line-2 bg-surface px-4 py-2.5 text-[13.5px] font-medium text-ink-2 transition-colors hover:border-blush-d hover:text-blush-d"
            >
              Report a problem
            </button>
          </>
        )}

        {props.status === "completed" && (
          <button
            type="button"
            onClick={() => setRebookOpen(true)}
            className="inline-flex items-center gap-2 rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-5 py-2.5 text-[13.5px] font-semibold text-gold-ink shadow-gold active:scale-[0.97]"
          >
            <RefreshCw className="size-4" aria-hidden="true" />
            Book again
          </button>
        )}

        {props.status === "confirmed" && (
          <AddToCalendarPopover
            bookingId={props.bookingId}
            title={props.serviceTitle}
            scheduledAtIso={props.scheduledAtIso}
            durationMinutes={props.durationMinutes}
            vendorName={props.vendorName}
          />
        )}

        {RESCHEDULABLE.has(props.status) && (
          <button
            type="button"
            onClick={() => setRescheduleOpen(true)}
            className="inline-flex items-center gap-2 rounded-full border border-line-2 bg-surface px-4 py-2.5 text-[13.5px] font-medium text-ink-2 hover:border-leaf-500 hover:text-ink"
          >
            <Calendar className="size-4 text-leaf-700" aria-hidden="true" />
            Reschedule
          </button>
        )}

        {CANCELLABLE.has(props.status) && (
          <button
            type="button"
            onClick={() => setCancelOpen(true)}
            className="inline-flex items-center gap-2 rounded-full border border-line-2 bg-surface px-4 py-2.5 text-[13.5px] font-medium text-blush-d hover:border-blush-d"
          >
            <XCircle className="size-4" aria-hidden="true" />
            Cancel booking
          </button>
        )}

        <button
          type="button"
          onClick={() => setReportOpen(true)}
          className="ml-auto inline-flex items-center gap-1.5 text-[12.5px] font-medium text-mut hover:text-ink"
        >
          <Flag className="size-3.5" aria-hidden="true" />
          Report
        </button>
      </div>

      <CancelDialog open={cancelOpen} onOpenChange={setCancelOpen} bookingId={props.bookingId} />
      <RescheduleSheet
        open={rescheduleOpen}
        onOpenChange={setRescheduleOpen}
        bookingId={props.bookingId}
        serviceId={props.serviceId}
      />
      <ConfirmCompleteDialog
        open={completeOpen}
        onOpenChange={setCompleteOpen}
        bookingId={props.bookingId}
      />
      <ReportProblemDialog
        open={problemOpen}
        onOpenChange={setProblemOpen}
        bookingId={props.bookingId}
      />
      <RebookQuickConfirmSheet
        open={rebookOpen}
        onOpenChange={setRebookOpen}
        bookingId={props.bookingId}
      />
      <ReportOrBlockDialog
        open={reportOpen}
        onOpenChange={setReportOpen}
        vendorName={props.vendorName}
      />
    </div>
  );
}
