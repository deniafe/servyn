import "server-only";
import { NextResponse } from "next/server";
import {
  hasAdminPermission,
  hasAnyAdminPermission,
  type AdminPermission,
} from "@servyn/shared";
import { requireAuth, type CurrentSessionIdentity } from "@/lib/auth";

export type AdminApiGate =
  | { ok: true; session: CurrentSessionIdentity }
  | { ok: false; response: NextResponse };

/**
 * Guards all `/api/v1/admin/*` route handlers:
 * - Requires authenticated active user
 * - Blocks impersonation sessions (must not access admin APIs while impersonating)
 * - Requires `isAdmin === true`
 * - When `required` permission(s) are supplied, enforces Admin RBAC (`adminRoles`).
 */
export async function requireAdminApi(
  required?: AdminPermission | readonly AdminPermission[],
): Promise<AdminApiGate> {
  const session = await requireAuth();

  if (session.impersonatedBy) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          ok: false,
          error: {
            code: "IMPERSONATION_FORBIDDEN",
            message: "Admin endpoints cannot be accessed during an impersonation session.",
          },
        },
        { status: 403 },
      ),
    };
  }

  if (!session.identity.user.isAdmin) {
    return {
      ok: false,
      response: NextResponse.json(
        { ok: false, error: { code: "FORBIDDEN", message: "Admin only" } },
        { status: 403 },
      ),
    };
  }

  if (required !== undefined) {
    const roles = session.identity.user.adminRoles ?? [];
    const allowed = Array.isArray(required)
      ? hasAnyAdminPermission(roles, required)
      : hasAdminPermission(roles, required as AdminPermission);
    if (!allowed) {
      return {
        ok: false,
        response: NextResponse.json(
          {
            ok: false,
            error: {
              code: "INSUFFICIENT_ADMIN_ROLE",
              message: "Your admin role does not have permission for this action.",
            },
          },
          { status: 403 },
        ),
      };
    }
  }

  return { ok: true, session };
}
