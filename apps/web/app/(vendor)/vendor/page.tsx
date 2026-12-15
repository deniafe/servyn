import { Suspense } from "react";
import type { Metadata } from "next";
import { asVendorId } from "@servyn/core";
import { getDb } from "@servyn/db";
import { createBookingRepository } from "@servyn/domain-booking";
import { createPaymentsRepository } from "@servyn/domain-payments";
import { requireRole } from "@/lib/auth";
import { VendorDashboardHomeClient } from "@/components/vendor/VendorDashboardHomeClient";
import type { VendorBookingItemDto } from "@servyn/shared";
import type { EarlyAdopterWaiver } from "@/components/vendor/EarlyAdopterStatusDialog";

export const metadata: Metadata = {
  title: "Vendor dashboard — Servyn",
  robots: { index: false, follow: false },
};

async function VendorDashboardContent() {
  const gate = await requireRole("vendor", { returnTo: "/vendor" });
  if (!gate.allowed) return null;

  const { identity } = gate.session;
  const vendor = identity.vendorProfile;

  // ── Defaults ──────────────────────────────────────────────────────────────
  let todayBookings: VendorBookingItemDto[] = [];
  let pendingCount = 0;
  let heldMinor = 0;
  let releasableMinor = 0;
  let releasedMinor = 0;
  let earlyAdopterWaiver: EarlyAdopterWaiver | null = null;

  if (vendor?.id) {
    const db = getDb();
    const vendorId = asVendorId(vendor.id as string);

    // Today's bookings
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const todayEnd = new Date();
    todayEnd.setHours(23, 59, 59, 999);

    try {
      const [todayResult, pendingResult, earningsResult] = await Promise.all([
        createBookingRepository(db).listBookingsForVendor(vendorId, {
          from: todayStart,
          to: todayEnd,
          limit: 20,
        }),
        createBookingRepository(db).listBookingsForVendor(vendorId, {
          status: "requested",
          limit: 100,
        }),
        createPaymentsRepository(db).getVendorEarnings(vendorId, { limit: 1 }),
      ]);

      todayBookings = todayResult.items.map((item) => ({
        id: item.id,
        status: item.status,
        serviceTitle: item.serviceTitle,
        customerName: item.customerDisplayName,
        scheduledAtIso: item.scheduledAt.toISOString(),
        durationMinutes: item.durationMinutes,
        grossMinor: item.grossMinor,
        platformFeeMinor: item.platformFeeMinor,
        vendorShareMinor: item.vendorShareMinor,
        paymentState: item.paymentState,
        autoReleaseAtIso: item.autoReleaseAt?.toISOString() ?? null,
        notes: item.notes,
        conversationId: item.conversationId,
        hasChildcareDetails: item.hasChildcareDetails,
        disputeId: item.disputeId,
      }));

      pendingCount = pendingResult.items.length;

      heldMinor = earningsResult.summary.heldMinor;
      releasableMinor = earningsResult.summary.releasableMinor;
      releasedMinor = earningsResult.summary.releasedMinor;
    } catch {
      // Graceful fallback to zeroed defaults
    }

    // Early-adopter waiver for dashboard badge (AD-51), isolated from booking/earnings queries
    try {
      const activeWaiver = await createPaymentsRepository(db).findActiveEarlyAdopterWaiverForVendor(
        vendorId,
        new Date(),
      );
      if (activeWaiver) {
        earlyAdopterWaiver = {
          feeOverrideBps: activeWaiver.feeOverrideBps,
          startsOn: activeWaiver.startsOn.toISOString(),
          endsOn:
            activeWaiver.endsOn.getFullYear() >= 2099
              ? null // sentinel date means open-ended
              : activeWaiver.endsOn.toISOString(),
        };
      }
    } catch {
      // Graceful fallback
    }
  }

  // ── Profile completeness ──────────────────────────────────────────────────
  const completenessItems = [
    { label: "Business name set", done: Boolean(vendor?.businessName) },
    { label: "Description added", done: Boolean(vendor?.description) },
    { label: "Stripe account connected", done: Boolean(vendor?.stripeAccountId) },
    { label: "Identity verified", done: vendor?.verificationStatus === "verified" },
    { label: "Payouts enabled", done: Boolean(vendor?.connectPayoutsEnabled) },
  ];
  const doneCount = completenessItems.filter((i) => i.done).length;
  const profileCompleteness = Math.round((doneCount / completenessItems.length) * 100);

  return (
    <VendorDashboardHomeClient
      businessName={vendor?.businessName ?? "Servyn Vendor"}
      verificationStatus={vendor?.verificationStatus ?? "unverified"}
      todayBookings={todayBookings}
      pendingCount={pendingCount}
      heldMinor={heldMinor}
      releasableMinor={releasableMinor}
      releasedMinor={releasedMinor}
      ratingAvg={vendor?.ratingAvg ?? 0}
      ratingCount={vendor?.ratingCount ?? 0}
      profileCompleteness={profileCompleteness}
      completenessItems={completenessItems}
      earlyAdopterWaiver={earlyAdopterWaiver}
    />
  );
}

export default function VendorDashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-24 animate-pulse rounded-lg border border-line bg-surface" />
            ))}
          </div>
          <div className="h-64 animate-pulse rounded-lg border border-line bg-surface" />
        </div>
      }
    >
      <VendorDashboardContent />
    </Suspense>
  );
}
