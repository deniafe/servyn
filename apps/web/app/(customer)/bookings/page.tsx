import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { requireAuth } from "@/lib/auth";
import { listCustomerBookings } from "@/lib/booking-data";
import { BookingsListClient } from "@/components/booking/BookingsListClient";

export const metadata: Metadata = {
  title: "My bookings — Servyn",
  robots: { index: false, follow: false },
};

async function BookingsContent() {
  const session = await requireAuth();
  const rows = await listCustomerBookings(session.identity.user.id as string);

  return (
    <div className="mx-auto max-w-[860px]">
      <div className="mb-7 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-gold-600">
            Customer account
          </p>
          <h1 className="mt-1.5 font-serif text-[clamp(1.5rem,2.5vw,2rem)] font-semibold leading-[1.15] tracking-[-0.02em] text-ink">
            My bookings
          </h1>
        </div>
        <div className="flex gap-2.5">
          <Link
            href="/quotes"
            className="rounded-full border border-line-2 bg-surface px-4 py-2 text-[13px] font-medium text-ink-2 hover:border-leaf-500 hover:text-ink"
          >
            My quotes
          </Link>
          <Link
            href="/services"
            className="rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-4 py-2 text-[13px] font-semibold text-gold-ink shadow-gold"
          >
            Find a service
          </Link>
        </div>
      </div>

      <BookingsListClient rows={rows} />
    </div>
  );
}

export default function CustomerBookingsPage() {
  return (
    <Suspense
      fallback={<div className="mx-auto h-64 max-w-[860px] animate-pulse rounded-lg bg-surface" />}
    >
      <BookingsContent />
    </Suspense>
  );
}
