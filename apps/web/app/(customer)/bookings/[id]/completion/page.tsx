import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2, ShieldCheck } from "lucide-react";
import { requireAuth } from "@/lib/auth";
import { customerTotalFor, loadBookingDetail } from "@/lib/booking-data";
import { getFeeConfig } from "@/lib/fee-config";
import { AutoReleaseCountdownBanner } from "@/components/booking/AutoReleaseCountdownBanner";
import { CompletionActionsClient } from "@/components/booking/CompletionActionsClient";
import { UnderReviewExplainer } from "@/components/booking/UnderReviewExplainer";

export const metadata: Metadata = {
  title: "Confirm completion — Servyn",
  robots: { index: false, follow: false },
};

function pence(minor: number): string {
  return `£${(minor / 100).toFixed(2)}`;
}

/**
 * U15 (page inventory §4.7): the completion confirmation page, reachable from
 * the email link. Confirms satisfactory completion (releases the protected
 * payment) or reports a problem (opens the minimal dispute gate).
 */
async function CompletionContent({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireAuth();
  const { id } = await params;

  const detail = await loadBookingDetail(id, {
    userId: session.identity.user.id as string,
    vendorId: session.identity.vendorProfile?.id as string | undefined,
  });
  if (!detail) notFound();

  const { booking, vendorName, service, payment } = detail;
  const customerTotalMinor = customerTotalFor(booking, getFeeConfig().model);
  const isCustomer = booking.customerId === (session.identity.user.id as string);
  if (!isCustomer) notFound();

  const paymentUnderReview =
    payment !== null && (payment.state === "disputed" || payment.state === "under_review");
  const settled = booking.status === "completed" && !paymentUnderReview;

  return (
    <div className="mx-auto max-w-[640px] space-y-6">
      <div>
        <Link
          href={`/bookings/${encodeURIComponent(booking.id as string)}`}
          className="text-[13px] font-medium text-leaf-700 hover:underline"
        >
          ← Back to my booking
        </Link>
        <div className="mt-3 flex items-center gap-3">
          <ShieldCheck className="size-7 text-leaf-600" aria-hidden="true" />
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-gold-600">
              Completion confirmation
            </p>
            <h1 className="font-serif text-[1.6rem] font-semibold leading-tight text-ink">
              Was everything satisfactory?
            </h1>
          </div>
        </div>
      </div>

      <div className="rounded-lg border border-line bg-surface p-6 shadow-soft">
        <p className="text-[14.5px] font-semibold text-ink">
          {service.title} · {vendorName}
        </p>
        <p className="mt-1 text-[13px] text-mut">
          Ref <span className="font-medium text-ink">{booking.id}</span> · Protected
          payment held:{" "}
          <span className="font-serif font-semibold text-ink">
            {pence(customerTotalMinor)}
          </span>
        </p>
        <p className="mt-2.5 text-[13.5px] leading-[1.6] text-ink-2">
          {booking.status === "vendor_complete"
            ? `${vendorName} marked this service complete. Confirm when you're happy — or report a problem to pause the payment. If you do nothing, the payment releases automatically 48 hours after the service was marked complete.`
            : booking.status === "completed"
              ? `This service has been confirmed complete and the protected payment has been released.`
              : `This booking is currently ${booking.status.replace(/_/g, " ")}. Completion confirmation becomes available once ${vendorName} marks the service complete.`}
        </p>
      </div>

      {booking.status === "vendor_complete" && !paymentUnderReview && (
        <>
          {payment?.autoReleaseAt && (
            <AutoReleaseCountdownBanner
              bookingId={booking.id as string}
              autoReleaseAtIso={payment.autoReleaseAt.toISOString()}
              vendorName={vendorName}
              initialNowIso={new Date().toISOString()}
            />
          )}
          <CompletionActionsClient
            bookingId={booking.id as string}
            vendorName={vendorName}
          />
        </>
      )}

      {paymentUnderReview && (
        <UnderReviewExplainer reason={detail.openDisputeReason} />
      )}

      {settled && (
        <div className="rounded-lg border border-leaf-200 bg-leaf-50 px-5 py-4 shadow-soft">
          <p className="flex items-center gap-2 text-[13.5px] font-semibold text-ink">
            <CheckCircle2 className="size-4 text-leaf-600" aria-hidden="true" />
            Already confirmed
          </p>
          <p className="mt-1 text-[13px] text-ink-2">
            This booking is complete and the protected payment has been released.{" "}
            <Link
              href={`/bookings/${encodeURIComponent(booking.id as string)}`}
              className="font-medium text-leaf-700 hover:underline"
            >
              View the booking
            </Link>
            .
          </p>
        </div>
      )}

      {booking.status === "refunded" && (
        <div className="rounded-lg border border-line bg-surface px-5 py-4 text-[13px] text-ink-2 shadow-soft">
          This booking was refunded under the pinned cancellation policy.
        </div>
      )}

      {booking.status === "cancelled" && (
        <div className="rounded-lg border border-line bg-surface px-5 py-4 text-[13px] text-ink-2 shadow-soft">
          This booking was cancelled, so there is nothing to confirm.
        </div>
      )}
    </div>
  );
}

export default function CompletionPage(props: { params: Promise<{ id: string }> }) {
  return (
    <Suspense
      fallback={<div className="mx-auto h-96 max-w-[640px] animate-pulse rounded-lg bg-surface" />}
    >
      <CompletionContent params={props.params} />
    </Suspense>
  );
}
