import { describe, it, expect } from "vitest";
import {
  ADMIN_PERMISSIONS,
  hasAdminPermission,
  hasAnyAdminPermission,
  isGmailAddress,
  isSuperAdmin,
} from "./admin-rbac";

describe("admin-rbac", () => {
  it("grants every permission to super_admin", () => {
    expect(isSuperAdmin(["super_admin"])).toBe(true);
    for (const perm of ADMIN_PERMISSIONS) {
      expect(hasAdminPermission(["super_admin"], perm)).toBe(true);
    }
  });

  it("denies all permissions when adminRoles is empty", () => {
    expect(isSuperAdmin([])).toBe(false);
    for (const perm of ADMIN_PERMISSIONS) {
      expect(hasAdminPermission([], perm)).toBe(false);
    }
  });

  it("restricts support to enquiries, reports, and read-only lookups", () => {
    expect(hasAdminPermission(["support"], "admin.support.read")).toBe(true);
    expect(hasAdminPermission(["support"], "admin.support.write")).toBe(true);
    expect(hasAdminPermission(["support"], "admin.reports.read")).toBe(true);
    expect(hasAdminPermission(["support"], "admin.users.read")).toBe(true);

    expect(hasAdminPermission(["support"], "admin.users.delete")).toBe(false);
    expect(hasAdminPermission(["support"], "admin.users.moderate")).toBe(false);
    expect(hasAdminPermission(["support"], "admin.payments.manage")).toBe(false);
    expect(hasAdminPermission(["support"], "admin.admins.manage")).toBe(false);
  });

  it("allows trust_ops to moderate/delete users, verify vendors, and resolve disputes, but not manage admins or payments", () => {
    expect(hasAdminPermission(["trust_ops"], "admin.users.delete")).toBe(true);
    expect(hasAdminPermission(["trust_ops"], "admin.users.moderate")).toBe(true);
    expect(hasAdminPermission(["trust_ops"], "admin.verifications.review")).toBe(true);
    expect(hasAdminPermission(["trust_ops"], "admin.disputes.resolve")).toBe(true);

    expect(hasAdminPermission(["trust_ops"], "admin.admins.manage")).toBe(false);
    expect(hasAdminPermission(["trust_ops"], "admin.payments.manage")).toBe(false);
    expect(hasAdminPermission(["trust_ops"], "admin.users.impersonate")).toBe(false);
  });

  it("allows social_growth to manage recruitment, analytics, and fee waivers", () => {
    expect(hasAdminPermission(["social_growth"], "admin.recruitment.manage")).toBe(true);
    expect(hasAdminPermission(["social_growth"], "admin.analytics.read")).toBe(true);
    expect(hasAdminPermission(["social_growth"], "admin.fee_waivers.manage")).toBe(true);

    expect(hasAdminPermission(["social_growth"], "admin.users.delete")).toBe(false);
    expect(hasAdminPermission(["social_growth"], "admin.admins.manage")).toBe(false);
  });

  it("unions permissions across multiple roles", () => {
    const roles = ["support", "social_growth"] as const;
    expect(hasAdminPermission(roles, "admin.support.write")).toBe(true);
    expect(hasAdminPermission(roles, "admin.recruitment.manage")).toBe(true);
    expect(hasAnyAdminPermission(roles, ["admin.admins.manage", "admin.analytics.read"])).toBe(true);
    expect(hasAdminPermission(roles, "admin.admins.manage")).toBe(false);
  });

  it("validates Gmail addresses case-insensitively", () => {
    expect(isGmailAddress("deniafe@gmail.com")).toBe(true);
    expect(isGmailAddress("  Alice.Smith@Gmail.COM ")).toBe(true);
    expect(isGmailAddress("bob@googlemail.com")).toBe(true);
    expect(isGmailAddress("carol@outlook.com")).toBe(false);
    expect(isGmailAddress("evil@gmail.com.attacker.org")).toBe(false);
    expect(isGmailAddress("@gmail.com")).toBe(false);
  });
});
