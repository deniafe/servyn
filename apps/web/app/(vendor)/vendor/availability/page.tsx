import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@servyn/db";
import { asVendorId } from "@servyn/core";
import { createBookingRepository, type ConflictResult } from "@servyn/domain-booking";
import { createVendorRepository } from "@servyn/domain-catalog";
import { requireRole } from "@/lib/auth";
import { WorkingHoursGrid } from "@/components/vendor/calendar/WorkingHoursGrid";
import { BlockedDatesSection } from "@/components/vendor/calendar/BlockedDatesSection";
import {
  ServiceSettingsSection,
  type ServiceSettingsItem,
} from "@/components/vendor/calendar/ServiceSettingsSection";

export const metadata: Metadata = {
  title: "Availability — Servyn Vendor",
};

const DAY_MS = 86_400_000;

async function AvailabilityContent() {
  const gate = await requireRole("vendor", {
    returnTo: "/vendor/availability",
  });
  if (!gate.allowed) return null;

  const vendor = gate.session.identity.vendorProfile;
  if (!vendor) return null;

  const db = getDb();
  const bookingRepo = createBookingRepository(db);
  const vendorRepo = createVendorRepository(db);
  const vendorId = asVendorId(vendor.id as string);

  const now = new Date();
  const horizon = new Date(now.getTime() + 90 * DAY_MS);

  const [rules, exceptions, activeServices, activeBookings] = await Promise.all([
    bookingRepo.findAvailabilityRulesByVendorId(vendorId),
    bookingRepo.findAvailabilityExceptionsByVendorAndRange(vendorId, now, horizon),
    vendorRepo.findActiveServicesByVendorId(vendor.id as string),
    bookingRepo.findActiveBookingsByVendorAndRange(vendorId, now, horizon),
  ]);

  // Per-weekday + overall conflict summaries from active bookings (next 90 days)
  const bookingDates = [
    ...new Set(activeBookings.map((b) => b.scheduledAt.toISOString().slice(0, 10))),
  ].sort();

  const conflictsByWeekday: Record<number, ConflictResult> = {};
  for (const date of bookingDates) {
    const weekday = new Date(`${date}T00:00:00.000Z`).getUTCDay();
    const existing = conflictsByWeekday[weekday];
    const dayCount = activeBookings.filter(
      (b) => b.scheduledAt.toISOString().slice(0, 10) === date,
    ).length;
    conflictsByWeekday[weekday] = existing
      ? { count: existing.count + dayCount, earliestDate: existing.earliestDate }
      : { count: dayCount, earliestDate: date };
  }
  const overallConflict: ConflictResult = {
    count: activeBookings.length,
    earliestDate: bookingDates[0] ?? null,
  };

  const unavailable = exceptions
    .filter((e) => e.kind === "unavailable")
    .sort((a, b) => a.date.getTime() - b.date.getTime());
  const overrides = exceptions
    .filter((e) => e.kind === "available_override")
    .sort((a, b) => a.date.getTime() - b.date.getTime());

  const serviceItems: ServiceSettingsItem[] = activeServices.map((s) => ({
    id: s.id as string,
    title: s.title,
    leadTimeMinutes: s.leadTimeMinutes,
    bufferMinutes: s.bufferMinutes,
  }));

  return (
    <div className="mx-auto max-w-[860px] space-y-10">
      <div>
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-gold-600">
          Vendor dashboard
        </p>
        <h1 className="mt-1.5 font-serif text-[clamp(1.5rem,2.5vw,1.9rem)] font-semibold leading-[1.15] tracking-[-0.02em] text-ink">
          Availability
        </h1>
        <p className="mt-1.5 text-[14px] leading-[1.6] text-mut">
          Control when customers can book you.
        </p>
      </div>

      <section>
        <WorkingHoursGrid
          rules={rules}
          overallConflict={overallConflict}
          conflictsByWeekday={conflictsByWeekday}
        />
      </section>

      <section>
        <BlockedDatesSection
          exceptions={unavailable}
          mode="block"
          activeBookingDates={bookingDates}
          blockedDates={unavailable.map((e) => e.date.toISOString().slice(0, 10))}
          overrideDates={overrides.map((e) => e.date.toISOString().slice(0, 10))}
        />
      </section>

      <section>
        <BlockedDatesSection
          exceptions={overrides}
          mode="override"
          activeBookingDates={bookingDates}
          blockedDates={unavailable.map((e) => e.date.toISOString().slice(0, 10))}
          overrideDates={overrides.map((e) => e.date.toISOString().slice(0, 10))}
        />
      </section>

      <ServiceSettingsSection services={serviceItems} />

      <div>
        <Link
          href="/vendor"
          className="text-[13.5px] font-medium text-leaf-700 transition-colors hover:text-leaf-900"
        >
          ← Back to dashboard
        </Link>
      </div>
    </div>
  );
}

export default function VendorAvailabilityPage() {
  return (
    <Suspense
      fallback={<div className="mx-auto h-64 max-w-[860px] animate-pulse rounded-lg bg-surface" />}
    >
      <AvailabilityContent />
    </Suspense>
  );
}
