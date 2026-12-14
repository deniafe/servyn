import "server-only";
import { NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { createAdminRepository } from "@servyn/domain-admin";
import { createLogger } from "@servyn/observability";
import { requireAdminApi } from "@/lib/admin-auth";

const logger = createLogger({ service: "web", module: "api.admin.users.detail" });

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const gate = await requireAdminApi("admin.users.read");
  if (!gate.ok) return gate.response;

  const { id } = await params;

  try {
    const repo = createAdminRepository(getDb());
    const user = await repo.findUserDetailForAdmin(id);
    if (!user) {
      return NextResponse.json(
        { ok: false, error: { code: "NOT_FOUND", message: "User not found" } },
        { status: 404 },
      );
    }
    const serialized = {
      ...user,
      joinedAt: user.joinedAt instanceof Date ? user.joinedAt.toISOString() : String(user.joinedAt),
    };
    return NextResponse.json({ ok: true, data: serialized });
  } catch (err) {
    logger.error("GET /api/v1/admin/users/[id] failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Failed" } },
      { status: 500 },
    );
  }
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const gate = await requireAdminApi("admin.users.delete");
  if (!gate.ok) return gate.response;
  const { session } = gate;

  const { id } = await params;
  const actorId = session.identity.user.id;

  if (id === actorId) {
    return NextResponse.json(
      { ok: false, error: { code: "FORBIDDEN", message: "You cannot delete your own account." } },
      { status: 403 },
    );
  }

  try {
    const repo = createAdminRepository(getDb());
    const target = await repo.findUserDetailForAdmin(id);
    if (!target) {
      return NextResponse.json(
        { ok: false, error: { code: "NOT_FOUND", message: "User not found" } },
        { status: 404 },
      );
    }

    if (target.adminRoles.includes("super_admin")) {
      return NextResponse.json(
        { ok: false, error: { code: "FORBIDDEN", message: "Super Admin accounts cannot be deleted directly." } },
        { status: 403 },
      );
    }

    const res = await repo.softDeleteUser(id, actorId);
    if (!res.ok) {
      return NextResponse.json(
        { ok: false, error: { code: res.code, message: res.message } },
        { status: res.code === "NOT_FOUND" ? 404 : 409 },
      );
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    logger.error("DELETE /api/v1/admin/users/[id] failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Failed to delete user" } },
      { status: 500 },
    );
  }
}
