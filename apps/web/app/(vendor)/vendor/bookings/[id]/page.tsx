import { notFound } from "next/navigation";
import { Suspense } from "react";
import type { Metadata } from "next";
import { asBookingId, asVendorId } from "@servyn/core";
import { getDb } from "@servyn/db";
import { createBookingRepository } from "@servyn/domain-booking";
import { requireRole } from "@/lib/auth";
import { VendorBookingDetailClient } from "@/components/vendor/VendorBookingDetailClient";
import type { TimelineEventItem } from "@/components/booking/StatusTimeline";
import type { VendorBookingItemDto } from "@servyn/shared";

export const metadata: Metadata = {
  title: "Booking detail — Servyn Vendor",
  robots: { index: false, follow: false },
};

async function VendorBookingDetailContent({ bookingId }: { bookingId: string }) {
  const gate = await requireRole("vendor", { returnTo: `/vendor/bookings/${bookingId}` });
  if (!gate.allowed) return null;

  const vendor = gate.session.identity.vendorProfile;
  if (!vendor?.id) return notFound();

  const db = getDb();
  const bookingRepo = createBookingRepository(db);

  const item = await bookingRepo.getBookingForVendor(
    asVendorId(vendor.id as string),
    asBookingId(bookingId),
  );
  if (!item) return notFound();

  const rawEvents = await bookingRepo.findBookingEventsByBookingId(asBookingId(bookingId));
  const events: TimelineEventItem[] = rawEvents.map((ev) => ({
    id: ev.id as string,
    status: ev.status,
    actorId: ev.actorId as string,
    at: ev.at,
    reason: ev.metadata?.reason ?? null,
    proposedAt: ev.metadata?.proposedAt ?? null,
    capturedVia: ev.metadata?.capturedVia ?? null,
    actor: ev.metadata?.actor ?? null,
    adminNote: ev.metadata?.adminNote ?? null,
  }));

  const booking: VendorBookingItemDto = {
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
  };

  return (
    <VendorBookingDetailClient
      booking={booking}
      events={events}
      customerId={item.customerId}
    />
  );
}

export default async function VendorBookingDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-[700px] space-y-4">
          <div className="h-8 w-32 animate-pulse rounded-full bg-surface" />
          <div className="h-48 animate-pulse rounded-lg border border-line bg-surface" />
        </div>
      }
    >
      <VendorBookingDetailContent bookingId={id} />
    </Suspense>
  );
}
