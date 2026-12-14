import "server-only";
import { NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { createAdminRepository } from "@servyn/domain-admin";
import { createLogger } from "@servyn/observability";
import { requireAdminApi } from "@/lib/admin-auth";

const logger = createLogger({ service: "web", module: "api.admin.admin-invitations.revoke" });

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const gate = await requireAdminApi("admin.admins.manage");
  if (!gate.ok) return gate.response;
  const { session } = gate;

  const { id } = await params;

  try {
    const repo = createAdminRepository(getDb());
    const revoked = await repo.revokeAdminInvitation(id, session.identity.user.id);
    if (!revoked) {
      return NextResponse.json(
        { ok: false, error: { code: "NOT_FOUND", message: "Pending invitation not found" } },
        { status: 404 },
      );
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    logger.error("DELETE /api/v1/admin/admin-invitations/[id] failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Failed to revoke invitation" } },
      { status: 500 },
    );
  }
}
