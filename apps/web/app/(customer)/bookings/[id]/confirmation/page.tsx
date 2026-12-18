import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import { requireAuth } from "@/lib/auth";
import { loadBookingDetail } from "@/lib/booking-data";
import { reconcileBookingPaymentIntent } from "@/lib/stripe-reconcile";
import { getDb } from "@servyn/db";
import { AddToCalendarPopover } from "@/components/booking/AddToCalendarPopover";

export const metadata: Metadata = {
  title: "Booking confirmation — Servyn",
  robots: { index: false, follow: false },
};

function pence(minor: number): string {
  return `£${(minor / 100).toFixed(2)}`;
}

async function ConfirmationContent({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireAuth();
  const { id } = await params;

  let detail = await loadBookingDetail(id, {
    userId: session.identity.user.id as string,
    vendorId: session.identity.vendorProfile?.id as string | undefined,
  });
  if (!detail) notFound();
  if (detail.booking.status === "accepted" && detail.payment?.state === "processing") {
    const reconciled = await reconcileBookingPaymentIntent(id, getDb());
    if (reconciled) {
      const refreshed = await loadBookingDetail(id, {
        userId: session.identity.user.id as string,
        vendorId: session.identity.vendorProfile?.id as string | undefined,
      });
      if (refreshed) detail = refreshed;
    }
  }

  const { booking, vendorName, service, payment, customerTotalMinor } = detail;
  const isTestModePaid = payment !== null && payment.stripePaymentIntentId === null;

  return (
    <div className="mx-auto max-w-[640px] space-y-6">
      {isTestModePaid && (
        <div className="rounded-lg border border-gold-300 bg-gold-50 px-5 py-3.5 text-[13.5px] font-semibold text-ink">
          Test payment — no money has moved.
        </div>
      )}

      <div className="rounded-lg border border-line bg-surface p-8 shadow-soft">
        <div className="flex items-center gap-3">
          <CheckCircle2 className="size-7 text-leaf-600" aria-hidden="true" />
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-gold-600">
              {booking.status === "requested" ? "Request sent" : "Booking confirmed"}
            </p>
            <h1 className="font-serif text-[1.65rem] font-semibold leading-tight text-ink">
              {booking.status === "requested"
                ? `Waiting for ${vendorName}`
                : `You're booked with ${vendorName}`}
            </h1>
          </div>
        </div>

        <dl className="mt-6 space-y-3 border-t border-line pt-5 text-[14px]">
          <div className="flex justify-between gap-4">
            <dt className="text-mut">Reference</dt>
            <dd className="font-medium text-ink">{booking.id}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-mut">Service</dt>
            <dd className="font-medium text-ink">{service.title}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-mut">When</dt>
            <dd className="font-medium text-ink">
              {booking.scheduledAt.toLocaleString("en-GB", {
                weekday: "short",
                day: "numeric",
                month: "short",
                year: "numeric",
                hour: "2-digit",
                minute: "2-digit",
                timeZone: "UTC",
              })}{" "}
              UTC
            </dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-mut">
              {booking.status === "confirmed" ? "Total paid" : "Estimated total"}
            </dt>
            <dd className="font-serif text-[1.15rem] font-semibold text-ink">
              {pence(customerTotalMinor)}
            </dd>
          </div>
        </dl>

        <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-line pt-5">
          <Link
            href={`/bookings/${encodeURIComponent(booking.id as string)}`}
            className="rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-5 py-2.5 text-[13.5px] font-semibold text-gold-ink shadow-gold"
          >
            View booking
          </Link>
          <AddToCalendarPopover
            bookingId={booking.id as string}
            title={service.title}
            scheduledAtIso={booking.scheduledAt.toISOString()}
            durationMinutes={booking.durationMinutes}
            vendorName={vendorName}
          />
        </div>
      </div>
    </div>
  );
}

export default function BookingConfirmationPage(props: { params: Promise<{ id: string }> }) {
  return (
    <Suspense
      fallback={<div className="mx-auto h-72 max-w-[640px] animate-pulse rounded-lg bg-surface" />}
    >
      <ConfirmationContent params={props.params} />
    </Suspense>
  );
}
