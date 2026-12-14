import "server-only";
import { NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { createAdminRepository } from "@servyn/domain-admin";
import { createLogger } from "@servyn/observability";
import { requireAdminApi } from "@/lib/admin-auth";


const logger = createLogger({ service: "web", module: "api.admin.vendors.reinstate" });

export async function PATCH(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const gate = await requireAdminApi("admin.vendors.moderate");
  if (!gate.ok) return gate.response;
  const { session } = gate;

  const { id } = await params;

  try {
    const repo = createAdminRepository(getDb());
    await repo.reinstateVendor(id, session.identity.user.id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    logger.error("PATCH /api/v1/admin/vendors/[id]/reinstate failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Failed to reinstate vendor" } },
      { status: 500 },
    );
  }
}
