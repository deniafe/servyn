import "server-only";
import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod/v4";
import { getDb } from "@servyn/db";
import { AdminRoleSchema } from "@servyn/shared";
import { createAdminRepository } from "@servyn/domain-admin";
import { createLogger } from "@servyn/observability";
import { requireAdminApi } from "@/lib/admin-auth";

const logger = createLogger({ service: "web", module: "api.admin.admin-users.roles" });

const PatchRolesSchema = z.object({
  adminRoles: z.array(AdminRoleSchema).min(1).max(5),
});

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const gate = await requireAdminApi("admin.admins.manage");
  if (!gate.ok) return gate.response;
  const { session } = gate;

  const { id } = await params;
  const parsed = PatchRolesSchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: { code: "BAD_REQUEST", message: "At least one valid admin role is required." } },
      { status: 400 },
    );
  }

  const nextRoles = Array.from(new Set(parsed.data.adminRoles));

  try {
    const repo = createAdminRepository(getDb());
    const target = await repo.findUserDetailForAdmin(id);
    if (!target) {
      return NextResponse.json(
        { ok: false, error: { code: "NOT_FOUND", message: "Admin user not found" } },
        { status: 404 },
      );
    }

    const wasSuperAdmin = target.adminRoles.includes("super_admin");
    const willBeSuperAdmin = nextRoles.includes("super_admin");

    if (wasSuperAdmin && !willBeSuperAdmin) {
      if (id === session.identity.user.id) {
        return NextResponse.json(
          { ok: false, error: { code: "FORBIDDEN", message: "You cannot remove your own Super Admin role." } },
          { status: 403 },
        );
      }
      const superCount = await repo.countActiveSuperAdmins();
      if (superCount <= 1) {
        return NextResponse.json(
          { ok: false, error: { code: "LAST_SUPER_ADMIN", message: "Cannot demote the last active Super Admin." } },
          { status: 400 },
        );
      }
    }

    await repo.updateAdminRoles(id, nextRoles, session.identity.user.id);
    return NextResponse.json({ ok: true, data: { userId: id, adminRoles: nextRoles } });
  } catch (err) {
    logger.error("PATCH /api/v1/admin/admin-users/[id]/roles failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Failed to update admin roles" } },
      { status: 500 },
    );
  }
}
