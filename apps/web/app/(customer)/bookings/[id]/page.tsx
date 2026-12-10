import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAuth } from "@/lib/auth";
import { loadBookingDetail } from "@/lib/booking-data";
import { isTestPaymentsEnabled } from "@/lib/booking-service";
import { getFeeConfig } from "@/lib/fee-config";
import { StatusTimeline } from "@/components/booking/StatusTimeline";
import { BookingDetailClient } from "@/components/booking/BookingDetailClient";
import { AutoReleaseCountdownBanner } from "@/components/booking/AutoReleaseCountdownBanner";
import { UnderReviewExplainer } from "@/components/booking/UnderReviewExplainer";

export const metadata: Metadata = {
  title: "Booking details — Servyn",
  robots: { index: false, follow: false },
};

function pence(minor: number): string {
  return `£${(minor / 100).toFixed(2)}`;
}

function paymentStripCopy(status: string, paymentState?: string | null): string {
  if (status === "requested" || status === "accepted" || status === "declined") {
    return "No payment has been taken yet.";
  }
  if (status === "refunded" || paymentState === "refunded") {
    return "Refund recorded under the pinned cancellation policy.";
  }
  if (paymentState === "disputed" || paymentState === "under_review" || status === "disputed") {
    return "Protected payment is paused while our team reviews the reported problem.";
  }
  if (paymentState === "released" || status === "completed") {
    return "Protected payment released to the vendor.";
  }
  return "Protected payment holds your money until the service is complete.";
}

async function BookingDetailContent({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireAuth();
  const { id } = await params;

  const detail = await loadBookingDetail(id, {
    userId: session.identity.user.id as string,
    vendorId: session.identity.vendorProfile?.id as string | undefined,
  });
  if (!detail) notFound();

  const { booking, events, service, vendorName, vendorSlug, payment, customerTotalMinor } = detail;
  const feeModel = getFeeConfig().model;
  const address = booking.eventDetails?.address;
  const addOns = booking.eventDetails?.selectedAddOns ?? [];
  const addOnNames = new Map((service.addOns ?? []).map((a) => [a.id, a.name]));

  return (
    <div className="mx-auto max-w-[820px] space-y-6">
      <div>
        <Link href="/bookings" className="text-[13px] font-medium text-leaf-700 hover:underline">
          ← Back to my bookings
        </Link>
        <h1 className="mt-2 font-serif text-[clamp(1.5rem,2.5vw,2rem)] font-semibold leading-tight text-ink">
          {service.title}
        </h1>
        <p className="mt-1 text-[14px] text-ink-2">
          with{" "}
          <Link href={`/services/${encodeURIComponent(vendorSlug)}`} className="font-semibold hover:underline">
            {vendorName}
          </Link>{" "}
          · Ref <span className="font-medium text-ink">{booking.id}</span>
        </p>
      </div>

      {/* Payment state strip */}
      <div className="rounded-lg border border-leaf-200 bg-leaf-50 px-5 py-3.5 text-[13.5px] text-ink-2">
        <span className="font-semibold text-ink">Payment status:</span>{" "}
        {paymentStripCopy(booking.status, payment?.state)}
        {payment && payment.stripePaymentIntentId === null && (
          <span className="ml-2 font-semibold text-butter-d">(Test payment — no money moved)</span>
        )}
      </div>

      {/* U15: auto-release countdown while the vendor has marked complete */}
      {booking.status === "vendor_complete" &&
        payment?.autoReleaseAt &&
        payment.state !== "disputed" &&
        payment.state !== "under_review" && (
          <AutoReleaseCountdownBanner
            bookingId={booking.id as string}
            autoReleaseAtIso={payment.autoReleaseAt.toISOString()}
            vendorName={vendorName}
            initialNowIso={new Date().toISOString()}
          />
        )}

      {/* U15: under-review explainer when a dispute pauses the payout */}
      {payment && (payment.state === "disputed" || payment.state === "under_review") && (
        <UnderReviewExplainer reason={detail.openDisputeReason} />
      )}

      {/* U16: dispute navigation — open case or resolved outcome */}
      {detail.dispute && detail.dispute.state !== "closed" && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-gold-500/40 bg-gold-50 px-5 py-3.5 text-[13.5px]">
          <span className="text-ink-2">
            {detail.dispute.state === "resolved_customer" || detail.dispute.state === "resolved_vendor"
              ? "This booking had a dispute that has been resolved."
              : "A dispute is open on this booking."}
          </span>
          {(detail.dispute.state === "resolved_customer" ||
            detail.dispute.state === "resolved_vendor") ? (
            <Link
              href={`/bookings/${encodeURIComponent(booking.id as string)}/outcome`}
              className="font-semibold text-leaf-700 hover:underline"
            >
              View outcome →
            </Link>
          ) : (
            <Link
              href={`/bookings/${encodeURIComponent(booking.id as string)}/disputes`}
              className="font-semibold text-leaf-700 hover:underline"
            >
              View dispute →
            </Link>
          )}
        </div>
      )}

      {/* Interactive actions */}
      <div className="rounded-lg border border-line bg-surface p-5 shadow-soft">
        <BookingDetailClient
          bookingId={booking.id as string}
          serviceId={service.id as string}
          serviceTitle={service.title}
          vendorName={vendorName}
          scheduledAtIso={booking.scheduledAt.toISOString()}
          durationMinutes={booking.durationMinutes}
          status={booking.status}
          testPaymentsEnabled={isTestPaymentsEnabled()}
          outstandingProposal={detail.outstandingRescheduleProposal}
          proposalFromCounterparty={
            detail.outstandingRescheduleActorId !== null &&
            detail.outstandingRescheduleActorId !== (session.identity.user.id as string)
          }
        />
      </div>

      {/* Key details + price breakdown */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <div className="rounded-lg border border-line bg-surface p-5 shadow-soft space-y-3 text-[13.5px]">
          <h2 className="font-serif text-[1.1rem] font-semibold text-ink">Booking details</h2>
          <div>
            <p className="text-[12px] uppercase tracking-wide text-mut">Scheduled time</p>
            <p className="font-medium text-ink">
              {booking.scheduledAt.toLocaleString("en-GB", {
                weekday: "short",
                day: "numeric",
                month: "short",
                year: "numeric",
                hour: "2-digit",
                minute: "2-digit",
                timeZone: "UTC",
              })}{" "}
              UTC ({booking.durationMinutes} mins)
            </p>
          </div>
          {address && (
            <div>
              <p className="text-[12px] uppercase tracking-wide text-mut">Address</p>
              <p className="text-ink-2">
                {address.line1}, {address.city}, {address.postcode}
              </p>
            </div>
          )}
          {booking.eventDetails?.notes && (
            <div>
              <p className="text-[12px] uppercase tracking-wide text-mut">Notes</p>
              <p className="text-ink-2">{booking.eventDetails.notes}</p>
            </div>
          )}
          {addOns.length > 0 && (
            <div>
              <p className="text-[12px] uppercase tracking-wide text-mut">Add-ons</p>
              <p className="text-ink-2">
                {addOns.map((a) => `${a.quantity}× ${addOnNames.get(a.id) ?? a.id}`).join(", ")}
              </p>
            </div>
          )}
        </div>

        <div className="rounded-lg border border-line bg-surface p-5 shadow-soft space-y-2.5 text-[13.5px]">
          <h2 className="font-serif text-[1.1rem] font-semibold text-ink">Price summary</h2>
          <div className="flex justify-between text-ink-2">
            <span>Service &amp; add-ons</span>
            <span>{pence(booking.grossPrice.amountMinor)}</span>
          </div>
          <div className="flex justify-between text-ink-2">
            <span>{feeModel === "on_top" ? "Servyn booking fee" : "Included Servyn fee"}</span>
            <span>{pence(booking.platformFee.amountMinor)}</span>
          </div>
          <div className="flex justify-between border-t border-line pt-2.5 font-semibold text-ink">
            <span>Total</span>
            <span className="font-serif text-[1.15rem]">{pence(customerTotalMinor)}</span>
          </div>
        </div>
      </div>

      {/* Status timeline */}
      <div className="rounded-lg border border-line bg-surface p-5 shadow-soft">
        <h2 className="mb-4 font-serif text-[1.1rem] font-semibold text-ink">Status timeline</h2>
        <StatusTimeline
          events={events.map((e) => ({
            id: e.id as string,
            status: e.status,
            actorId: e.actorId as string,
            at: e.at,
            reason: e.metadata?.reason ?? null,
            proposedAt: e.metadata?.proposedAt ?? null,
            capturedVia: e.metadata?.capturedVia ?? null,
          }))}
          currentStatus={booking.status}
          customerId={booking.customerId as string}
        />
      </div>
    </div>
  );
}

export default function BookingDetailPage(props: { params: Promise<{ id: string }> }) {
  return (
    <Suspense
      fallback={<div className="mx-auto h-96 max-w-[820px] animate-pulse rounded-lg bg-surface" />}
    >
      <BookingDetailContent params={props.params} />
    </Suspense>
  );
}
