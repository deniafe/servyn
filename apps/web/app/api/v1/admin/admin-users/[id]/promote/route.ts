import "server-only";
import { NextResponse } from "next/server";
import { z } from "zod/v4";
import { getDb } from "@servyn/db";
import { AdminRoleSchema } from "@servyn/shared";
import { createAdminRepository } from "@servyn/domain-admin";
import { createLogger } from "@servyn/observability";
import { requireAdminApi } from "@/lib/admin-auth";

const logger = createLogger({ service: "web", module: "api.admin.admin-users.promote" });

const PromoteBodySchema = z.object({
  adminRoles: z.array(AdminRoleSchema).min(1).max(5).optional(),
});

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const gate = await requireAdminApi("admin.admins.manage");
  if (!gate.ok) return gate.response;
  const { session } = gate;

  const { id } = await params;
  const parsed = PromoteBodySchema.safeParse(await req.json().catch(() => ({})));
  const roles = parsed.success && parsed.data.adminRoles
    ? Array.from(new Set(parsed.data.adminRoles))
    : (["support"] as const);

  try {
    const repo = createAdminRepository(getDb());
    await repo.promoteToAdmin(id, session.identity.user.id, [...roles]);
    return NextResponse.json({ ok: true, data: { adminRoles: roles } });
  } catch (err) {
    logger.error("POST /api/v1/admin/admin-users/[id]/promote failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Failed to promote user" } },
      { status: 500 },
    );
  }
}
