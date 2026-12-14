import "server-only";
import { Suspense } from "react";
import type { Metadata } from "next";
import { requireAdminPermission } from "@/lib/auth";
import { getDb } from "@servyn/db";
import { createAdminRepository } from "@servyn/domain-admin";
import { resolveSiteUrl } from "@/lib/seo/metadata";
import { createLogger } from "@servyn/observability";
import { AdminForbiddenCard } from "@/components/admin/AdminForbiddenCard";
import { AdminUsersListClient } from "@/components/admin/admin-users/AdminUsersListClient";

const logger = createLogger({ service: "web", module: "admin.admin-users" });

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
  let adminUsers: Awaited<ReturnType<typeof repo.findAdminUsers>> = [];
  let invitationsRaw: Awaited<ReturnType<typeof repo.listAdminInvitations>> = [];
  let loadError = false;

  try {
    [adminUsers, invitationsRaw] = await Promise.all([
      repo.findAdminUsers(),
      repo.listAdminInvitations(50).catch(() => []),
    ]);
  } catch (err) {
    loadError = true;
    logger.error("Failed to load admin users page", {
      err: err instanceof Error ? err.message : String(err),
    });
  }

  const siteUrl = resolveSiteUrl();

  const toSafeIso = (val: unknown): string => {
    if (val instanceof Date && !Number.isNaN(val.getTime())) return val.toISOString();
    if (typeof val === "string") {
      const parsed = new Date(val);
      if (!Number.isNaN(parsed.getTime())) return parsed.toISOString();
    }
    return new Date(0).toISOString();
  };

  const serializedUsers = adminUsers.map((u) => ({
    ...u,
    joinedAt: toSafeIso(u.joinedAt),
  }));

  const serializedInvitations = invitationsRaw.map((inv) => ({
    id: inv.id,
    email: inv.email,
    adminRoles: inv.adminRoles,
    invitedByEmail: inv.invitedByEmail,
    status: inv.status,
    url: `${siteUrl}/admin-invite/${encodeURIComponent(inv.token)}`,
    expiresAt: toSafeIso(inv.expiresAt),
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
      {loadError ? (
        <div className="rounded-lg border border-line bg-blush px-4 py-3 text-[13px] text-blush-d">
          Could not load admin users right now. Please refresh or check server logs.
        </div>
      ) : (
        <AdminUsersListClient
          users={serializedUsers}
          invitations={serializedInvitations}
          currentUserId={gate.session.identity.user.id}
        />
      )}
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
