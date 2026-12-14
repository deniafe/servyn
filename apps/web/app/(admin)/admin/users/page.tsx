import "server-only";
import type { Metadata } from "next";
import { requireAdminPermission } from "@/lib/auth";
import { AdminForbiddenCard } from "@/components/admin/AdminForbiddenCard";
import { getDb } from "@servyn/db";
import { createAdminRepository } from "@servyn/domain-admin";
import { AdminUserListClient } from "@/components/admin/users/AdminUserListClient";

export const metadata: Metadata = {
  title: "User management — Admin",
  robots: { index: false, follow: false },
};

interface Props {
  searchParams: Promise<{ q?: string; cursor?: string }>;
}

export default async function AdminUsersPage({ searchParams }: Props) {
  const gate = await requireAdminPermission("admin.users.read");
  if (!gate.allowed) return <AdminForbiddenCard />;

  const { q } = await searchParams;
  const repo = createAdminRepository(getDb());
  const users = await repo.findUsersForAdmin({ q, limit: 50 });

  const serialized = users.map((u) => ({
    ...u,
    joinedAt: u.joinedAt instanceof Date ? u.joinedAt.toISOString() : String(u.joinedAt),
  }));

  return (
    <div>
      <div className="mb-7">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-gold-600">
          Admin console
        </p>
        <h1 className="mt-1 font-serif text-[clamp(1.5rem,2.5vw,2rem)] font-semibold text-ink">
          User management
        </h1>
        <p className="mt-1 text-[13.5px] text-mut">
          All registered accounts. Search by email, view roles, and manage account status.
        </p>
      </div>
      <AdminUserListClient users={serialized} />
    </div>
  );
}
