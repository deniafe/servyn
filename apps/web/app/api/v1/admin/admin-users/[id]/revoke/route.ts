import "server-only";
import { NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { createAdminRepository } from "@servyn/domain-admin";
import { createLogger } from "@servyn/observability";
import { requireAdminApi } from "@/lib/admin-auth";

const logger = createLogger({ service: "web", module: "api.admin.admin-users.revoke" });

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const gate = await requireAdminApi("admin.admins.manage");
  if (!gate.ok) return gate.response;
  const { session } = gate;

  const { id } = await params;
  const actorId = session.identity.user.id;

  if (id === actorId) {
    return NextResponse.json(
      { ok: false, error: { code: "FORBIDDEN", message: "Cannot revoke your own admin role" } },
      { status: 403 },
    );
  }

  try {
    const repo = createAdminRepository(getDb());
    const target = await repo.findUserDetailForAdmin(id);
    if (target?.adminRoles.includes("super_admin")) {
      const superCount = await repo.countActiveSuperAdmins();
      if (superCount <= 1) {
        return NextResponse.json(
          { ok: false, error: { code: "LAST_SUPER_ADMIN", message: "Cannot revoke the last active Super Admin." } },
          { status: 400 },
        );
      }
    }

    await repo.revokeAdmin(id, actorId);
    return NextResponse.json({ ok: true });
  } catch (err) {
    logger.error("POST /api/v1/admin/admin-users/[id]/revoke failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Failed to revoke admin role" } },
      { status: 500 },
    );
  }
}
