import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { auth, currentUser } from "@clerk/nextjs/server";
import { getDb, auditLog } from "@servyn/db";
import { newUlid } from "@servyn/core";
import {
  authorizeRole,
  createIdentityRepository,
  resolveRoles,
  syncClerkUser,
  type ResolvedIdentity,
  type RoleContext,
  RoleContextSchema,
} from "@servyn/domain-identity";
import {
  DEFAULT_SUPER_ADMIN_EMAILS,
  hasAdminPermission,
  hasAnyAdminPermission,
  type AdminPermission,
} from "@servyn/shared";
import { IMPERSONATE_COOKIE, verifyImpersonationToken } from "@/lib/impersonate";

function getSuperAdminEmailSet(): Set<string> {
  const raw = process.env["SUPER_ADMIN_EMAILS"] ?? "";
  const emails = raw
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter((e) => e.length > 0);
  emails.push(...DEFAULT_SUPER_ADMIN_EMAILS);
  return new Set(emails);
}

export const ACTIVE_ROLE_COOKIE = "sv_active_role";

export interface ImpersonationContext {
  actorClerkId: string;
  targetEmail: string;
  expiresAt: number;
}

export interface CurrentSessionIdentity {
  identity: ResolvedIdentity;
  clerkUserId: string;
  activeRole: RoleContext;
  impersonatedBy?: ImpersonationContext;
}

export async function getCurrentIdentity(): Promise<CurrentSessionIdentity | null> {
  const { userId: clerkUserId } = await auth();
  if (!clerkUserId) return null;

  const db = getDb();
  const repo = createIdentityRepository(db);

  const found = await repo.findIdentityWithRolesByClerkId(clerkUserId);

  // JIT fallback if user.created webhook hasn't arrived yet (or in local dev without tunnel)
  let identity: ResolvedIdentity;
  if (!found) {
    const clerkUser = await currentUser();
    if (!clerkUser) return null;

    const primaryEmail =
      clerkUser.emailAddresses.find((e) => e.id === clerkUser.primaryEmailAddressId)
        ?.emailAddress ??
      clerkUser.emailAddresses[0]?.emailAddress ??
      `${clerkUserId}@clerk.local`;

    const primaryPhone =
      clerkUser.phoneNumbers.find((p) => p.id === clerkUser.primaryPhoneNumberId)?.phoneNumber ??
      clerkUser.phoneNumbers[0]?.phoneNumber ??
      null;

    const fullName = [clerkUser.firstName, clerkUser.lastName]
      .filter((p): p is string => Boolean(p && p.trim().length > 0))
      .join(" ")
      .trim();

    const displayName =
      fullName.length > 0
        ? fullName
        : (clerkUser.username ?? primaryEmail.split("@")[0] ?? "Servyn Member");

    identity = await syncClerkUser(repo, {
      clerkUserId,
      email: primaryEmail,
      phone: primaryPhone,
      displayName,
    });
  } else {
    identity = {
      user: found.user,
      customerProfile: found.customerProfile,
      vendorProfile: found.vendorProfile,
      roles: resolveRoles(found.user, found.customerProfile, found.vendorProfile),
    };
  }

  // U35 (AD-54): Auto-bootstrap super_admin for configured initial super admin emails
  const superAdminEmails = getSuperAdminEmailSet();
  if (
    identity.user.status === "active" &&
    superAdminEmails.has(identity.user.email.trim().toLowerCase()) &&
    !identity.user.adminRoles.includes("super_admin")
  ) {
    const promoted = await repo.grantSuperAdminByEmail(identity.user.email).catch(() => null);
    if (promoted) {
      identity = {
        ...identity,
        user: promoted,
        roles: resolveRoles(promoted, identity.customerProfile, identity.vendorProfile),
      };
      void db
        .insert(auditLog)
        .values({
          id: newUlid(),
          actorId: promoted.id,
          action: "admin.bootstrap",
          resourceType: "user",
          resourceId: promoted.id,
          metadata: { email: promoted.email, adminRoles: promoted.adminRoles, source: "env" },
          at: Date.now(),
        })
        .catch(() => {});
    }
  }

  const cookieStore = await cookies();
  // AD-33: Signed-cookie impersonation (read-only customer context, 60-min TTL)
  const impersonation = verifyImpersonationToken(cookieStore.get(IMPERSONATE_COOKIE)?.value);
  if (impersonation && impersonation.actorClerkId === clerkUserId && identity.user.isAdmin) {
    const targetFound = await repo.findIdentityWithRolesByClerkId(impersonation.targetClerkId);
    if (targetFound && !targetFound.user.isAdmin) {
      // Fire-and-forget per-request audit entry for active impersonation session
      void db
        .insert(auditLog)
        .values({
          id: newUlid(),
          actorId: identity.user.id,
          action: "impersonation.access",
          resourceType: "user",
          resourceId: targetFound.user.id,
          metadata: {
            impersonatedBy: identity.user.id,
            targetUserId: targetFound.user.id,
            targetEmail: impersonation.targetEmail,
          },
          at: Date.now(),
        })
        .catch(() => {});

      const targetIdentity: ResolvedIdentity = {
        user: targetFound.user,
        customerProfile: targetFound.customerProfile,
        vendorProfile: null,
        roles: ["customer"],
      };
      return {
        identity: targetIdentity,
        clerkUserId: impersonation.targetClerkId,
        activeRole: "customer",
        impersonatedBy: {
          actorClerkId: impersonation.actorClerkId,
          targetEmail: impersonation.targetEmail,
          expiresAt: impersonation.expiresAt,
        },
      };
    }
  }

  const cookieRole = cookieStore.get(ACTIVE_ROLE_COOKIE)?.value;
  const parsedCookie = RoleContextSchema.safeParse(cookieRole);
  const activeRole: RoleContext =
    parsedCookie.success && identity.roles.includes(parsedCookie.data)
      ? parsedCookie.data
      : "customer";

  return {
    identity,
    clerkUserId,
    activeRole,
  };
}

export async function requireAuth(): Promise<CurrentSessionIdentity> {
  const current = await getCurrentIdentity();
  if (!current) {
    redirect("/sign-in");
  }
  if (current.identity.user.status !== "active") {
    redirect("/suspended");
  }
  return current;
}

export async function requireRole(
  role: RoleContext,
  options: { returnTo?: string } = {},
): Promise<
  | { allowed: true; session: CurrentSessionIdentity }
  | { allowed: false; status: 403; session: CurrentSessionIdentity }
> {
  void options;
  const session = await requireAuth();
  if (session.impersonatedBy && role !== "customer") {
    redirect("/dashboard");
  }
  const decision = authorizeRole(session.identity, role);

  if (!decision.allowed) {
    if (decision.httpStatus === 307 && decision.redirectTo) {
      redirect(decision.redirectTo);
    }
    return { allowed: false, status: 403, session };
  }

  return { allowed: true, session };
}

export async function requireAdminPermission(
  permission: AdminPermission,
): Promise<
  | { allowed: true; session: CurrentSessionIdentity }
  | { allowed: false; status: 403; session: CurrentSessionIdentity }
> {
  const gate = await requireRole("admin");
  if (!gate.allowed) return gate;

  if (!hasAdminPermission(gate.session.identity.user.adminRoles, permission)) {
    return { allowed: false, status: 403, session: gate.session };
  }

  return gate;
}

export async function requireAnyAdminPermission(
  permissions: readonly AdminPermission[],
): Promise<
  | { allowed: true; session: CurrentSessionIdentity }
  | { allowed: false; status: 403; session: CurrentSessionIdentity }
> {
  const gate = await requireRole("admin");
  if (!gate.allowed) return gate;

  if (!hasAnyAdminPermission(gate.session.identity.user.adminRoles, permissions)) {
    return { allowed: false, status: 403, session: gate.session };
  }

  return gate;
}
