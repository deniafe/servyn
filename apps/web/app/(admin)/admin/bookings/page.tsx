import "server-only";
import type { Metadata } from "next";
import { requireAdminPermission } from "@/lib/auth";
import { AdminForbiddenCard } from "@/components/admin/AdminForbiddenCard";
import { getDb } from "@servyn/db";
import { createAdminRepository } from "@servyn/domain-admin";
import { AdminBookingListClient } from "@/components/admin/bookings/AdminBookingListClient";

export const metadata: Metadata = {
  title: "Booking oversight — Admin",
  robots: { index: false, follow: false },
};

interface Props {
  searchParams: Promise<{ q?: string; status?: string; cursor?: string }>;
}

export default async function AdminBookingsPage({ searchParams }: Props) {
  const gate = await requireAdminPermission("admin.bookings.read");
  if (!gate.allowed) return <AdminForbiddenCard />;

  const { q, status, cursor } = await searchParams;
  const repo = createAdminRepository(getDb());
  const rows = await repo.findBookingsForAdmin({ q, status, cursor, limit: 51 });
  const hasMore = rows.length === 51;
  const pageRows = hasMore ? rows.slice(0, 50) : rows;
  const nextCursor = hasMore ? (pageRows[pageRows.length - 1]?.id ?? null) : null;

  const serialized = pageRows.map((b) => ({
    ...b,
    bookedAt: b.bookedAt instanceof Date ? b.bookedAt.toISOString() : String(b.bookedAt),
  }));

  return (
    <div>
      <div className="mb-7">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-gold-600">
          Admin console
        </p>
        <h1 className="mt-1 font-serif text-[clamp(1.5rem,2.5vw,2rem)] font-semibold text-ink">
          Booking oversight
        </h1>
        <p className="mt-1 text-[13.5px] text-mut">
          All bookings across all vendors. Force-cancel or investigate stuck bookings.
        </p>
      </div>
      <AdminBookingListClient bookings={serialized} nextCursor={nextCursor} />
    </div>
  );
}
