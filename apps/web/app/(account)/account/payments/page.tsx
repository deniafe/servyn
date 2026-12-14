import "server-only";
import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { ShieldCheck } from "lucide-react";
import { requireAuth } from "@/lib/auth";
import { listCustomerBookings } from "@/lib/booking-data";
import { formatPence } from "@/lib/format-pence";

export const metadata: Metadata = {
  robots: "noindex",
  title: "Payments — Servyn",
};

async function PaymentsContent() {
  const session = await requireAuth();
  const bookings = await listCustomerBookings(session.identity.user.id as string);
  const paid = bookings.filter((b) => b.status !== "requested" && b.status !== "declined");

  return (
    <div className="mx-auto max-w-[700px]">
      <div className="mb-8">
        <p className="mb-1 text-[11px] font-bold uppercase tracking-[0.14em] text-leaf-700">
          Account
        </p>
        <h1 className="font-serif text-[1.6rem] font-semibold text-ink">Payments</h1>
        <p className="mt-1 text-[13.5px] text-mut">
          Your protected payments for bookings. Open a booking for its full receipt.
        </p>
      </div>

      <section className="mb-5 flex items-start gap-3 rounded-lg border border-line bg-surface-2 p-4">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-leaf-700" aria-hidden="true" />
        <p className="text-[13px] text-mut">
          Card details are entered securely with Stripe and are never stored by Servyn, so there are
          no saved cards to manage here. You choose how to pay at checkout.
        </p>
      </section>

      {paid.length === 0 ? (
        <p className="rounded-lg border border-line bg-surface p-6 text-[13.5px] text-mut">
          No payments yet.{" "}
          <Link href="/services" className="text-leaf-700 underline underline-offset-2">
            Browse services
          </Link>
          .
        </p>
      ) : (
        <ul className="space-y-3">
          {paid.map((b) => (
            <li key={b.id}>
              <Link
                href={`/bookings/${encodeURIComponent(b.id)}`}
                className="flex items-center justify-between gap-3 rounded-lg border border-line bg-surface p-4 shadow-soft transition-colors hover:border-leaf-500"
              >
                <div className="min-w-0">
                  <p className="truncate text-[14px] font-semibold text-ink">{b.serviceTitle}</p>
                  <p className="text-[12.5px] text-mut">
                    {b.vendorName} · {new Date(b.scheduledAt).toLocaleDateString("en-GB")} ·{" "}
                    {b.status.replace(/_/g, " ")}
                  </p>
                </div>
                <p className="shrink-0 font-serif text-base font-semibold text-ink">
                  {formatPence(b.customerTotalMinor)}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function AccountPaymentsPage() {
  return (
    <Suspense fallback={<div className="mx-auto h-72 max-w-[700px] rounded-lg bg-surface" />}>
      <PaymentsContent />
    </Suspense>
  );
}
