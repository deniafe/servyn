import "server-only";
import { NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { createAdminRepository } from "@servyn/domain-admin";
import { createLogger } from "@servyn/observability";
import { requireAdminApi } from "@/lib/admin-auth";


const logger = createLogger({ service: "web", module: "api.admin.users.reinstate" });

export async function PATCH(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const gate = await requireAdminApi("admin.users.moderate");
  if (!gate.ok) return gate.response;
  const { session } = gate;

  const { id } = await params;

  try {
    const repo = createAdminRepository(getDb());
    await repo.reinstateUser(id, session.identity.user.id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    logger.error("PATCH /api/v1/admin/users/[id]/reinstate failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Failed to reinstate user" } },
      { status: 500 },
    );
  }
}
