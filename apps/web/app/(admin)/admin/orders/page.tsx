import "server-only";
import type { Metadata } from "next";
import { requireAdminPermission } from "@/lib/auth";
import { AdminForbiddenCard } from "@/components/admin/AdminForbiddenCard";
import { getDb } from "@servyn/db";
import { createAdminRepository } from "@servyn/domain-admin";
import { AdminOrderListClient } from "@/components/admin/orders/AdminOrderListClient";

export const metadata: Metadata = {
  title: "Order oversight — Admin",
  robots: { index: false, follow: false },
};

interface Props {
  searchParams: Promise<{ q?: string; status?: string }>;
}

export default async function AdminOrdersPage({ searchParams }: Props) {
  const gate = await requireAdminPermission("admin.orders.read");
  if (!gate.allowed) return <AdminForbiddenCard />;

  const { q, status } = await searchParams;
  const repo = createAdminRepository(getDb());
  const orders = await repo.findOrdersForAdmin({ q, status, limit: 50 });

  const serialized = orders.map((o) => ({
    ...o,
    placedAt: o.placedAt instanceof Date ? o.placedAt.toISOString() : String(o.placedAt),
  }));

  return (
    <div>
      <div className="mb-7">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-gold-600">
          Admin console
        </p>
        <h1 className="mt-1 font-serif text-[clamp(1.5rem,2.5vw,2rem)] font-semibold text-ink">
          Order oversight
        </h1>
        <p className="mt-1 text-[13.5px] text-mut">
          All marketplace orders across all sellers. Search by ID or customer email.
        </p>
      </div>
      <AdminOrderListClient orders={serialized} />
    </div>
  );
}
