import { z } from "zod/v4";

export const ADMIN_ROLES = [
  "super_admin",
  "support",
  "trust_ops",
  "social_growth",
  "finance",
] as const;

export const AdminRoleSchema = z.enum(ADMIN_ROLES);
export type AdminRole = z.infer<typeof AdminRoleSchema>;

export const DEFAULT_SUPER_ADMIN_EMAIL = "deniafe@gmail.com";
export const DEFAULT_SUPER_ADMIN_EMAILS = [
  "deniafe@gmail.com",
  "servyn2026@gmail.com",
] as const;

export const ADMIN_ROLE_META: Record<
  AdminRole,
  { label: string; description: string; pillClass: string }
> = {
  super_admin: {
    label: "Super Admin",
    description:
      "Full unrestricted access. Only role that can invite/promote/revoke admins and manage platform configuration.",
    pillClass: "bg-gold-100 text-butter-d border border-gold-300",
  },
  support: {
    label: "Support & Enquiries",
    description:
      "Customer enquiries, support inbox, user reports, and read-only lookup of users, vendors, bookings, and orders.",
    pillClass: "bg-sky text-sky-d",
  },
  trust_ops: {
    label: "Trust & Operations",
    description:
      "Approve/reject verifications & listings, moderate reviews, approve/suspend vendors, suspend/delete users, resolve disputes & safety reports.",
    pillClass: "bg-mint text-mint-d",
  },
  social_growth: {
    label: "Social & Growth",
    description:
      "Vendor recruitment pipeline, invitation links, analytics dashboards & exports, and promo/fee waivers.",
    pillClass: "bg-lav text-lav-d",
  },
  finance: {
    label: "Finance",
    description:
      "Payments, manual release & refund, stale-payout reconciliation, platform fee configuration, and financial context.",
    pillClass: "bg-peach text-peach-d",
  },
};

export const ADMIN_PERMISSIONS = [
  "admin.dashboard.read",
  "admin.support.read",
  "admin.support.write",
  "admin.reports.read",
  "admin.reports.write",
  "admin.users.read",
  "admin.users.moderate",
  "admin.users.delete",
  "admin.users.impersonate",
  "admin.vendors.read",
  "admin.vendors.moderate",
  "admin.verifications.review",
  "admin.listings.moderate",
  "admin.reviews.moderate",
  "admin.disputes.resolve",
  "admin.safety.manage",
  "admin.bookings.read",
  "admin.bookings.manage",
  "admin.orders.read",
  "admin.orders.manage",
  "admin.payments.read",
  "admin.payments.manage",
  "admin.fee_config.manage",
  "admin.fee_waivers.manage",
  "admin.recruitment.manage",
  "admin.analytics.read",
  "admin.policy.manage",
  "admin.taxonomy.manage",
  "admin.sla.manage",
  "admin.notifications.read",
  "admin.data_rights.manage",
  "admin.audit.read",
  "admin.ops.read",
  "admin.admins.manage",
] as const;

export type AdminPermission = (typeof ADMIN_PERMISSIONS)[number];

const ROLE_PERMISSIONS: Record<Exclude<AdminRole, "super_admin">, ReadonlySet<AdminPermission>> = {
  support: new Set<AdminPermission>([
    "admin.dashboard.read",
    "admin.support.read",
    "admin.support.write",
    "admin.reports.read",
    "admin.reports.write",
    "admin.users.read",
    "admin.vendors.read",
    "admin.bookings.read",
    "admin.orders.read",
  ]),
  trust_ops: new Set<AdminPermission>([
    "admin.dashboard.read",
    "admin.support.read",
    "admin.support.write",
    "admin.reports.read",
    "admin.reports.write",
    "admin.users.read",
    "admin.users.moderate",
    "admin.users.delete",
    "admin.vendors.read",
    "admin.vendors.moderate",
    "admin.verifications.review",
    "admin.listings.moderate",
    "admin.reviews.moderate",
    "admin.disputes.resolve",
    "admin.safety.manage",
    "admin.bookings.read",
    "admin.bookings.manage",
    "admin.orders.read",
    "admin.orders.manage",
  ]),
  social_growth: new Set<AdminPermission>([
    "admin.dashboard.read",
    "admin.vendors.read",
    "admin.fee_waivers.manage",
    "admin.recruitment.manage",
    "admin.analytics.read",
  ]),
  finance: new Set<AdminPermission>([
    "admin.dashboard.read",
    "admin.vendors.read",
    "admin.bookings.read",
    "admin.orders.read",
    "admin.payments.read",
    "admin.payments.manage",
    "admin.fee_config.manage",
    "admin.fee_waivers.manage",
    "admin.analytics.read",
  ]),
};

export function isSuperAdmin(adminRoles: readonly AdminRole[]): boolean {
  return adminRoles.includes("super_admin");
}

export function hasAdminPermission(
  adminRoles: readonly AdminRole[],
  permission: AdminPermission,
): boolean {
  if (adminRoles.length === 0) return false;
  if (isSuperAdmin(adminRoles)) return true;
  return adminRoles.some((role) => {
    if (role === "super_admin") return true;
    return ROLE_PERMISSIONS[role].has(permission);
  });
}

export function hasAnyAdminPermission(
  adminRoles: readonly AdminRole[],
  permissions: readonly AdminPermission[],
): boolean {
  return permissions.some((p) => hasAdminPermission(adminRoles, p));
}

export function isGmailAddress(email: string): boolean {
  const normalized = email.trim().toLowerCase();
  const atIndex = normalized.lastIndexOf("@");
  if (atIndex <= 0) return false;
  const domain = normalized.slice(atIndex + 1);
  return domain === "gmail.com" || domain === "googlemail.com";
}
