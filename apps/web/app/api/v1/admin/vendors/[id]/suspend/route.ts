import "server-only";
import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod/v4";
import { getDb } from "@servyn/db";
import { createAdminRepository } from "@servyn/domain-admin";
import { createLogger } from "@servyn/observability";
import { requireAdminApi } from "@/lib/admin-auth";


const logger = createLogger({ service: "web", module: "api.admin.vendors.suspend" });

const BodySchema = z.object({
  reason: z.string().min(1),
  note: z.string().optional().default(""),
});

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const gate = await requireAdminApi("admin.vendors.moderate");
  if (!gate.ok) return gate.response;
  const { session } = gate;

  const { id } = await params;
  const parsed = BodySchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: { code: "BAD_REQUEST", message: "reason is required" } },
      { status: 400 },
    );
  }

  try {
    const repo = createAdminRepository(getDb());
    await repo.suspendVendor(id, session.identity.user.id, parsed.data.reason, parsed.data.note);
    return NextResponse.json({ ok: true });
  } catch (err) {
    logger.error("PATCH /api/v1/admin/vendors/[id]/suspend failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Failed to suspend vendor" } },
      { status: 500 },
    );
  }
}
