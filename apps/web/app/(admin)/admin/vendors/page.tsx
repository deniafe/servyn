import "server-only";
import type { Metadata } from "next";
import { requireAdminPermission } from "@/lib/auth";
import { AdminForbiddenCard } from "@/components/admin/AdminForbiddenCard";
import { getDb } from "@servyn/db";
import { createAdminRepository } from "@servyn/domain-admin";
import { AdminVendorListClient } from "@/components/admin/vendors/AdminVendorListClient";

export const metadata: Metadata = {
  title: "Vendors & sellers — Admin",
  robots: { index: false, follow: false },
};

interface Props {
  searchParams: Promise<{ q?: string; status?: string }>;
}

export default async function AdminVendorsPage({ searchParams }: Props) {
  const gate = await requireAdminPermission("admin.vendors.read");
  if (!gate.allowed) return <AdminForbiddenCard />;

  const { q, status } = await searchParams;
  const validStatus = (status === "pending" || status === "suspended") ? status : "all";

  const repo = createAdminRepository(getDb());
  const vendors = await repo.findVendorsForAdmin({
    q: q ?? undefined,
    status: validStatus,
    limit: 50,
  });

  const serialized = vendors.map((v) => ({
    ...v,
    joinedAt: v.joinedAt instanceof Date ? v.joinedAt.toISOString() : String(v.joinedAt),
  }));

  return (
    <div>
      <div className="mb-7">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-gold-600">
          Admin console
        </p>
        <h1 className="mt-1 font-serif text-[clamp(1.5rem,2.5vw,2rem)] font-semibold text-ink">
          Vendors &amp; sellers
        </h1>
        <p className="mt-1 text-[13.5px] text-mut">
          Manage vendor profiles, verification status, and account access.
        </p>
      </div>
      <AdminVendorListClient vendors={serialized} totalCount={serialized.length} />
    </div>
  );
}
