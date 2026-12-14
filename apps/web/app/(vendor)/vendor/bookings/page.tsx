import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { asVendorId } from "@servyn/core";
import { getDb } from "@servyn/db";
import { createBookingRepository } from "@servyn/domain-booking";
import { requireRole } from "@/lib/auth";
import { VendorBookingsClient } from "@/components/vendor/VendorBookingsClient";
import type { VendorBookingItemDto } from "@servyn/shared";

export const metadata: Metadata = {
  title: "Bookings management — Servyn Vendor",
  robots: { index: false, follow: false },
};

async function VendorBookingsContent() {
  const gate = await requireRole("vendor", { returnTo: "/vendor/bookings" });
  if (!gate.allowed) return null;

  const vendor = gate.session.identity.vendorProfile;
  if (!vendor?.id) return null;

  let initialBookings: VendorBookingItemDto[] = [];
  let initialNextCursor: string | null = null;

  try {
    const db = getDb();
    const repo = createBookingRepository(db);
    const result = await repo.listBookingsForVendor(asVendorId(vendor.id as string), {
      limit: 50,
    });
    initialBookings = result.items.map((item) => ({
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
    initialNextCursor = result.nextCursor;
  } catch {
    // Show empty state on error
  }

  return (
    <div className="mx-auto max-w-[900px]">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link href="/vendor" className="text-[13px] font-medium text-leaf-700 hover:underline">
            ← Back to dashboard
          </Link>
          <div className="mt-3">
            <span className="inline-flex rounded-full border border-gold-300 bg-gold-100 px-3 py-1 text-[11.5px] font-bold text-butter-d">
              Bookings
            </span>
          </div>
          <h1 className="mt-2 font-serif text-[clamp(1.5rem,2.5vw,2rem)] font-semibold leading-tight text-ink">
            Bookings management
          </h1>
          <p className="mt-1.5 text-[14px] text-mut">
            Manage all your bookings, respond to requests, and track completions.
          </p>
        </div>
        <Link
          href="/vendor/requests"
          className="rounded-full border border-line-2 bg-surface px-4 py-2 text-[13px] font-medium text-ink-2 hover:border-leaf-500 hover:text-ink"
        >
          Quick request queue →
        </Link>
      </div>

      <VendorBookingsClient
        initialBookings={initialBookings}
        initialNextCursor={initialNextCursor}
      />
    </div>
  );
}

export default function VendorBookingsPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-[900px] space-y-4">
          <div className="h-10 w-48 animate-pulse rounded-full bg-surface" />
          <div className="h-64 animate-pulse rounded-lg border border-line bg-surface" />
        </div>
      }
    >
      <VendorBookingsContent />
    </Suspense>
  );
}
