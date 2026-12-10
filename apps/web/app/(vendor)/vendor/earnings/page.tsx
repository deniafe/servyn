import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { asVendorId } from "@servyn/core";
import { getDb } from "@servyn/db";
import { createPaymentsRepository } from "@servyn/domain-payments";
import { requireRole } from "@/lib/auth";
import { EarningsSummaryTiles } from "@/components/vendor/EarningsSummaryTiles";
import { EarningsClient } from "@/components/vendor/EarningsClient";
import type { EarningsSummaryDto, TransactionItemDto } from "@servyn/shared";

export const metadata: Metadata = {
  title: "Earnings & payouts — Servyn Vendor",
  robots: { index: false, follow: false },
};

async function EarningsContent() {
  const gate = await requireRole("vendor", { requireMfa: true, returnTo: "/vendor/earnings" });
  if (!gate.allowed) return null;

  const { session } = gate;
  const vendor = session.identity.vendorProfile;

  let summary: EarningsSummaryDto = {
    heldMinor: 0,
    releasableMinor: 0,
    releasedMinor: 0,
    refundedMinor: 0,
    platformFeesMinor: 0,
    pendingCount: 0,
    releasedCount: 0,
  };
  let transactions: TransactionItemDto[] = [];
  let nextCursor: string | null = null;

  if (vendor?.id) {
    try {
      const earnings = await createPaymentsRepository(getDb()).getVendorEarnings(
        asVendorId(vendor.id as string),
        { limit: 50 },
      );
      summary = earnings.summary;
      transactions = earnings.transactions;
      nextCursor = earnings.nextCursor;
    } catch {
      // Fallback to zeroed defaults if DB query fails
    }
  }

  return (
    <div className="mx-auto max-w-[900px] space-y-6">
      <div>
        <Link href="/vendor" className="text-[13px] font-medium text-leaf-700 hover:underline">
          ← Back to dashboard
        </Link>
        <div className="mt-3">
          <span className="inline-flex rounded-full border border-gold-300 bg-gold-100 px-3 py-1 text-[11.5px] font-bold text-butter-d">
            Payments
          </span>
        </div>
        <h1 className="mt-2 font-serif text-[clamp(1.5rem,2.5vw,2rem)] font-semibold leading-tight text-ink">
          Earnings &amp; payouts
        </h1>
        <p className="mt-1.5 text-[14px] text-ink-2">
          Your protected payment balance and payout history.
        </p>
      </div>

      <EarningsSummaryTiles summary={summary} />

      <EarningsClient
        initialTransactions={transactions}
        initialNextCursor={nextCursor}
        hasStripeAccount={!!vendor?.stripeAccountId}
      />
    </div>
  );
}

export default function VendorEarningsPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-[900px] space-y-4">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-24 animate-pulse rounded-lg border border-line bg-surface"
              />
            ))}
          </div>
          <div className="h-64 animate-pulse rounded-lg border border-line bg-surface" />
        </div>
      }
    >
      <EarningsContent />
    </Suspense>
  );
}
