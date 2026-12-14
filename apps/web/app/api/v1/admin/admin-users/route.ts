import "server-only";
import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod/v4";
import { getDb } from "@servyn/db";
import { AdminRoleSchema } from "@servyn/shared";
import { createAdminRepository } from "@servyn/domain-admin";
import { createIdentityRepository } from "@servyn/domain-identity";
import { createLogger } from "@servyn/observability";
import { requireAdminApi } from "@/lib/admin-auth";

const logger = createLogger({ service: "web", module: "api.admin.admin-users" });

const CreateAdminSchema = z.object({
  email: z.string().trim().email(),
  adminRoles: z.array(AdminRoleSchema).min(1).max(5),
});

export async function GET(): Promise<NextResponse> {
  const gate = await requireAdminApi("admin.admins.manage");
  if (!gate.ok) return gate.response;

  try {
    const repo = createAdminRepository(getDb());
    const adminUsers = await repo.findAdminUsers();
    const serialized = adminUsers.map((u) => ({
      ...u,
      joinedAt: u.joinedAt instanceof Date ? u.joinedAt.toISOString() : String(u.joinedAt),
    }));
    return NextResponse.json({ ok: true, data: { users: serialized } });
  } catch (err) {
    logger.error("GET /api/v1/admin/admin-users failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Failed" } },
      { status: 500 },
    );
  }
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const gate = await requireAdminApi("admin.admins.manage");
  if (!gate.ok) return gate.response;
  const { session } = gate;

  const parsed = CreateAdminSchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: { code: "BAD_REQUEST", message: "Valid email and at least one role are required." } },
      { status: 400 },
    );
  }

  const db = getDb();
  const identityRepo = createIdentityRepository(db);
  const adminRepo = createAdminRepository(db);

  try {
    const target = await identityRepo.findUserByEmail(parsed.data.email);
    if (!target) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "NOT_FOUND",
            message: "No account found with that email. Use 'Invite admin (Gmail)' to invite them first.",
          },
        },
        { status: 404 },
      );
    }

    if (target.status !== "active") {
      return NextResponse.json(
        { ok: false, error: { code: "BAD_REQUEST", message: "Cannot promote a suspended or deleted user." } },
        { status: 400 },
      );
    }

    const uniqueRoles = Array.from(new Set(parsed.data.adminRoles));
    await adminRepo.promoteToAdmin(target.id, session.identity.user.id, uniqueRoles);

    return NextResponse.json({
      ok: true,
      data: { userId: target.id, email: target.email, adminRoles: uniqueRoles },
    });
  } catch (err) {
    logger.error("POST /api/v1/admin/admin-users failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Failed to promote user" } },
      { status: 500 },
    );
  }
}
