import "server-only";
import { Suspense } from "react";
import type { Metadata } from "next";
import { requireAdminPermission } from "@/lib/auth";
import { getDb } from "@servyn/db";
import { createAdminRepository } from "@servyn/domain-admin";
import { SITE_URL } from "@/lib/seo/metadata";
import { AdminForbiddenCard } from "@/components/admin/AdminForbiddenCard";
import { AdminUsersListClient } from "@/components/admin/admin-users/AdminUsersListClient";

export const metadata: Metadata = {
  title: "Admin users — Admin",
  robots: { index: false, follow: false },
};

async function AdminAdminUsersContent() {
  const gate = await requireAdminPermission("admin.admins.manage");
  if (!gate.allowed) {
    return <AdminForbiddenCard message="Only Super Admins can create, edit, or revoke admin accounts." />;
  }

  const repo = createAdminRepository(getDb());
  const [adminUsers, invitationsRaw] = await Promise.all([
    repo.findAdminUsers(),
    repo.listAdminInvitations(50).catch(() => []),
  ]);

  const siteUrl = process.env["NEXT_PUBLIC_APP_URL"]?.trim() || SITE_URL;

  const serializedUsers = adminUsers.map((u) => ({
    ...u,
    joinedAt: u.joinedAt instanceof Date ? u.joinedAt.toISOString() : String(u.joinedAt),
  }));

  const serializedInvitations = invitationsRaw.map((inv) => ({
    id: inv.id,
    email: inv.email,
    adminRoles: inv.adminRoles,
    invitedByEmail: inv.invitedByEmail,
    status: inv.status,
    url: `${siteUrl}/admin-invite/${encodeURIComponent(inv.token)}`,
    expiresAt: inv.expiresAt instanceof Date ? inv.expiresAt.toISOString() : String(inv.expiresAt),
  }));

  return (
    <div>
      <div className="mb-7">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-gold-600">
          Admin console
        </p>
        <h1 className="mt-1 font-serif text-[clamp(1.5rem,2.5vw,2rem)] font-semibold text-ink">
          Admin users &amp; roles
        </h1>
        <p className="mt-1 text-[13.5px] text-mut">
          Super Admins can invite new admins by Gmail (Google sign-in required), promote existing users, and assign granular roles.
        </p>
      </div>
      <AdminUsersListClient
        users={serializedUsers}
        invitations={serializedInvitations}
        currentUserId={gate.session.identity.user.id}
      />
    </div>
  );
}

export default function AdminAdminUsersPage() {
  return (
    <Suspense fallback={<div className="h-64 animate-pulse rounded-lg bg-surface" />}>
      <AdminAdminUsersContent />
    </Suspense>
  );
}
