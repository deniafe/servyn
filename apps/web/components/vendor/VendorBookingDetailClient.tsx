"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Calendar, Clock, MessageSquare, Shield, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import type { VendorBookingItemDto } from "@servyn/shared";
import { StatusTimeline, type TimelineEventItem } from "@/components/booking/StatusTimeline";

function formatTimeRemaining(isoDeadline: string): string {
  const remaining = new Date(isoDeadline).getTime() - Date.now();
  if (remaining <= 0) return "0h 0m";
  const h = Math.floor(remaining / (1000 * 60 * 60));
  const m = Math.floor((remaining % (1000 * 60 * 60)) / (1000 * 60));
  return `${h}h ${m}m`;
}
import { AcceptDeclineDialog } from "./AcceptDeclineDialog";
import { MarkCompleteDialog } from "./MarkCompleteDialog";
import { ReportNoShowDialog } from "./ReportNoShowDialog";
import { ProposeNewTimeDialog } from "./ProposeNewTimeDialog";
import { VendorCancelDialog } from "./VendorCancelDialog";

function formatMinorGBP(minor: number): string {
  return `£${(minor / 100).toFixed(2)}`;
}

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/London",
  });
}

const STATUS_PILL: Record<string, string> = {
  confirmed: "bg-mint text-mint-d",
  accepted: "bg-mint text-mint-d",
  completed: "bg-leaf-100 text-leaf-700",
  requested: "bg-butter text-butter-d",
  in_progress: "bg-sky text-sky-d",
  cancelled: "bg-blush text-blush-d",
  declined: "bg-blush text-blush-d",
  under_review: "bg-line text-mut",
};

interface Props {
  booking: VendorBookingItemDto;
  events: TimelineEventItem[];
  customerId: string;
}

export function VendorBookingDetailClient({ booking, events, customerId }: Props) {
  const router = useRouter();
  const [acceptOpen, setAcceptOpen] = React.useState(false);
  const [completeOpen, setCompleteOpen] = React.useState(false);
  const [noShowOpen, setNoShowOpen] = React.useState(false);
  const [proposeOpen, setProposeOpen] = React.useState(false);
  const [cancelOpen, setCancelOpen] = React.useState(false);

  function handleSuccess() {
    router.refresh();
  }

  const showAutoRelease =
    booking.paymentState === "held" && booking.autoReleaseAtIso != null;

  return (
    <div className="mx-auto max-w-[700px] space-y-6">
      {/* Header */}
      <div>
        <Link href="/vendor/bookings" className="text-[13px] font-medium text-leaf-700 hover:underline">
          ← All bookings
        </Link>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span
            className={cn(
              "rounded-full px-3 py-1 text-[11.5px] font-bold",
              STATUS_PILL[booking.status] ?? "bg-surface-2 text-mut",
            )}
          >
            {booking.status.replace(/_/g, " ")}
          </span>
          {booking.hasChildcareDetails && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-leaf-50 px-2.5 py-0.5 text-[12px] font-semibold text-leaf-800">
              <Shield className="size-3.5" /> Childcare booking
            </span>
          )}
        </div>
        <h1 className="mt-2 font-serif text-[clamp(1.4rem,2.5vw,1.8rem)] font-semibold leading-tight text-ink">
          {booking.serviceTitle}
        </h1>
        <p className="mt-1 text-[13.5px] text-mut">Customer: {booking.customerName}</p>
      </div>

      {/* Auto-release banner */}
      {showAutoRelease && (
        <div className="flex items-start gap-3 rounded-lg border border-gold-300 bg-gold-50 px-5 py-4 shadow-soft">
          <ShieldCheck className="mt-0.5 size-5 shrink-0 text-gold-600" aria-hidden="true" />
          <div>
            <p className="text-[13.5px] font-semibold text-ink">
              Protected payment auto-releases in {formatTimeRemaining(booking.autoReleaseAtIso!)}
            </p>
            <p className="mt-0.5 text-[12px] text-mut">
              The customer has been asked to confirm completion. If they don&rsquo;t respond, your
              payment releases automatically at the deadline.
            </p>
          </div>
        </div>
      )}

      {/* Booking details card */}
      <section className="rounded-[18px] border border-line bg-surface p-6 shadow-soft">
        <h2 className="mb-4 font-serif text-[1rem] font-semibold text-ink">Booking details</h2>
        <div className="space-y-3">
          <div className="flex items-start gap-3">
            <Calendar className="mt-0.5 size-4 shrink-0 text-leaf-600" aria-hidden="true" />
            <div>
              <p className="text-[12.5px] font-semibold text-mut">Scheduled</p>
              <p className="text-[13.5px] text-ink">{formatDateTime(booking.scheduledAtIso)}</p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <Clock className="mt-0.5 size-4 shrink-0 text-leaf-600" aria-hidden="true" />
            <div>
              <p className="text-[12.5px] font-semibold text-mut">Duration</p>
              <p className="text-[13.5px] text-ink">{booking.durationMinutes} minutes</p>
            </div>
          </div>
          {booking.notes && (
            <div className="mt-3 rounded-md border border-line bg-surface-2 px-3.5 py-3">
              <p className="text-[11.5px] font-bold uppercase tracking-wider text-mut">
                Customer notes
              </p>
              <p className="mt-1.5 text-[13px] text-ink-2">{booking.notes}</p>
            </div>
          )}
        </div>
      </section>

      {/* Payment card */}
      <section className="rounded-[18px] border border-line bg-surface p-6 shadow-soft">
        <h2 className="mb-4 font-serif text-[1rem] font-semibold text-ink">Payment</h2>
        <div className="space-y-2">
          <div className="flex justify-between text-[13.5px]">
            <span className="text-ink-2">Your price</span>
            <span className="font-semibold text-ink">{formatMinorGBP(booking.grossMinor)}</span>
          </div>
          <div className="flex justify-between text-[13.5px]">
            <span className="text-ink-2">Servyn platform fee</span>
            <span className="text-mut">−{formatMinorGBP(booking.platformFeeMinor)}</span>
          </div>
          <div className="flex justify-between border-t border-line pt-2 text-[14px]">
            <span className="font-semibold text-ink">You receive</span>
            <span className="font-serif text-[1.1rem] font-semibold text-leaf-800">
              {formatMinorGBP(booking.vendorShareMinor)}
            </span>
          </div>
          {booking.paymentState && (
            <p className="pt-1 text-[12px] text-mut">
              Payment status: {booking.paymentState.replace(/_/g, " ")}
            </p>
          )}
        </div>

        <div className="mt-3 rounded-md border border-line-2 bg-surface-2 px-3.5 py-2.5 text-[12px] text-mut">
          These are protected payments. Your earnings will be released to your Stripe account after
          the customer confirms completion or the 48-hour window elapses.
        </div>
      </section>

      {/* Chat link */}
      {booking.conversationId && (
        <div className="flex items-center justify-between gap-3 rounded-[18px] border border-line bg-surface p-5 shadow-soft">
          <div className="flex items-center gap-3">
            <span className="flex size-9 items-center justify-center rounded-full bg-leaf-50">
              <MessageSquare className="size-4 text-leaf-700" aria-hidden="true" />
            </span>
            <div>
              <p className="text-[13.5px] font-semibold text-ink">Customer chat</p>
              <p className="text-[12px] text-mut">
                Message the customer about this booking
              </p>
            </div>
          </div>
          <Link
            href={`/messages?conversation=${booking.conversationId}`}
            className="rounded-full border border-line-2 bg-surface-2 px-4 py-2 text-[12.5px] font-semibold text-ink-2 hover:border-leaf-500 hover:text-ink"
          >
            Open chat →
          </Link>
        </div>
      )}

      {/* Status timeline */}
      {events.length > 0 && (
        <section className="rounded-[18px] border border-line bg-surface p-6 shadow-soft">
          <h2 className="mb-4 font-serif text-[1rem] font-semibold text-ink">Status timeline</h2>
          <StatusTimeline
            events={events}
            currentStatus={booking.status}
            customerId={customerId}
            viewerRole="vendor"
          />
        </section>
      )}

      {/* Actions */}
      <div className="flex flex-wrap gap-2">
        {booking.status === "requested" && (
          <button
            type="button"
            onClick={() => setAcceptOpen(true)}
            className="cursor-pointer rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-5 py-2.5 text-[13px] font-semibold text-gold-ink shadow-gold hover:brightness-105"
          >
            Accept or decline
          </button>
        )}
        {(booking.status === "accepted" ||
          booking.status === "confirmed" ||
          booking.status === "in_progress") && (
          <>
            {(booking.status === "accepted" || booking.status === "confirmed") && (
              <button
                type="button"
                onClick={() => setProposeOpen(true)}
                className="cursor-pointer rounded-full border border-line-2 bg-surface-2 px-5 py-2.5 text-[13px] font-semibold text-ink-2 hover:border-leaf-500 hover:text-ink"
              >
                Propose new time
              </button>
            )}
            {(booking.status === "confirmed" || booking.status === "in_progress") && (
              <button
                type="button"
                onClick={() => setCompleteOpen(true)}
                className="cursor-pointer rounded-full bg-leaf-800 px-5 py-2.5 text-[13px] font-semibold text-cream hover:bg-leaf-700"
              >
                Mark complete
              </button>
            )}
            {booking.status === "confirmed" && (
              <button
                type="button"
                onClick={() => setNoShowOpen(true)}
                className="cursor-pointer rounded-full border border-line-2 bg-surface-2 px-5 py-2.5 text-[13px] font-semibold text-ink-2 hover:border-leaf-500 hover:text-ink"
              >
                Report no-show
              </button>
            )}
            {(booking.status === "accepted" || booking.status === "confirmed") && (
              <button
                type="button"
                onClick={() => setCancelOpen(true)}
                className="cursor-pointer rounded-full border border-blush bg-blush px-5 py-2.5 text-[13px] font-semibold text-blush-d hover:brightness-95"
              >
                Cancel booking
              </button>
            )}
          </>
        )}
      </div>

      <AcceptDeclineDialog
        open={acceptOpen}
        onOpenChange={setAcceptOpen}
        bookingId={booking.id}
        serviceTitle={booking.serviceTitle}
        customerName={booking.customerName}
        scheduledAtIso={booking.scheduledAtIso}
        onSuccess={handleSuccess}
      />
      <MarkCompleteDialog
        open={completeOpen}
        onOpenChange={setCompleteOpen}
        bookingId={booking.id}
        serviceTitle={booking.serviceTitle}
        onSuccess={handleSuccess}
      />
      <ReportNoShowDialog
        open={noShowOpen}
        onOpenChange={setNoShowOpen}
        bookingId={booking.id}
        serviceTitle={booking.serviceTitle}
        onSuccess={handleSuccess}
      />
      <ProposeNewTimeDialog
        open={proposeOpen}
        onOpenChange={setProposeOpen}
        bookingId={booking.id}
        currentScheduledAtIso={booking.scheduledAtIso}
        onSuccess={handleSuccess}
      />
      <VendorCancelDialog
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        bookingId={booking.id}
        serviceTitle={booking.serviceTitle}
        grossMinor={booking.grossMinor}
        onSuccess={handleSuccess}
      />
    </div>
  );
}
