import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Star } from "lucide-react";
import { requireAuth } from "@/lib/auth";
import { loadBookingDetail } from "@/lib/booking-data";
import { getDb } from "@servyn/db";
import { createReviewsRepository } from "@servyn/domain-reviews";
import { asBookingId } from "@servyn/core";
import { LeaveReviewClient } from "@/components/review/LeaveReviewClient";

export const metadata: Metadata = {
  title: "Leave a review — Servyn",
  robots: { index: false, follow: false },
};

async function ReviewContent({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireAuth();
  const { id } = await params;

  const detail = await loadBookingDetail(id, {
    userId: session.identity.user.id as string,
    vendorId: session.identity.vendorProfile?.id as string | undefined,
  });
  if (!detail) notFound();

  const { booking, service, vendorName } = detail;

  // Guard: only the customer for this booking may leave a review
  const isCustomer = (booking.customerId as string) === (session.identity.user.id as string);
  if (!isCustomer) redirect(`/bookings/${encodeURIComponent(id)}`);

  // Guard: booking must be completed
  if (booking.status !== "completed") {
    redirect(`/bookings/${encodeURIComponent(id)}`);
  }

  // Guard: check if a review already exists — if so, show settled state
  const db = getDb();
  const repo = createReviewsRepository(db);
  const existingReview = await repo.findReviewByBookingId(asBookingId(id));

  return (
    <div className="mx-auto max-w-[640px] space-y-6">
      <div>
        <Link
          href={`/bookings/${encodeURIComponent(id)}`}
          className="text-[13px] font-medium text-leaf-700 hover:underline"
        >
          ← Back to booking
        </Link>
        <div className="mt-3 flex items-center gap-3">
          <Star className="size-6 fill-gold-400 text-gold-400" aria-hidden />
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-gold-600">
              Leave a review
            </p>
            <h1 className="font-serif text-[1.6rem] font-semibold leading-tight text-ink">
              How was {vendorName}?
            </h1>
          </div>
        </div>
      </div>

      <div className="rounded-lg border border-line bg-surface p-5 shadow-soft">
        <p className="text-[13.5px] font-semibold text-ink">{service.title}</p>
        <p className="text-[13px] text-mut">
          with {vendorName} · Ref {booking.id as string}
        </p>
      </div>

      {existingReview ? (
        <div className="rounded-lg border border-leaf-200 bg-leaf-50 px-5 py-5 shadow-soft">
          <p className="text-[13.5px] font-semibold text-ink">You already reviewed this booking.</p>
          <div className="mt-2 flex items-center gap-0.5">
            {[1, 2, 3, 4, 5].map((s) => (
              <Star
                key={s}
                className={`size-4 ${s <= existingReview.rating ? "fill-gold-500 text-gold-500" : "fill-none text-line"}`}
                aria-hidden
              />
            ))}
          </div>
          {existingReview.body && (
            <p className="mt-2 text-[13.5px] text-ink-2">{existingReview.body}</p>
          )}
          <Link
            href={`/bookings/${encodeURIComponent(id)}`}
            className="mt-4 inline-block text-[13px] font-medium text-leaf-700 hover:underline"
          >
            Back to booking →
          </Link>
        </div>
      ) : (
        <LeaveReviewClient
          bookingId={id}
          vendorName={vendorName}
        />
      )}
    </div>
  );
}

export default function ReviewPage(props: { params: Promise<{ id: string }> }) {
  return (
    <Suspense
      fallback={<div className="mx-auto h-96 max-w-[640px] animate-pulse rounded-lg bg-surface" />}
    >
      <ReviewContent params={props.params} />
    </Suspense>
  );
}
