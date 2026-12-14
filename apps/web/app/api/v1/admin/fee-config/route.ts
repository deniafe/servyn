import "server-only";
import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod/v4";
import { getDb, auditLog } from "@servyn/db";
import { createAdminRepository } from "@servyn/domain-admin";
import { createLogger } from "@servyn/observability";
import { hasAdminPermission } from "@servyn/shared";
import { requireAdminApi } from "@/lib/admin-auth";
import { invalidateFeeConfigCache } from "@/lib/fee-config";
import { newUlid } from "@servyn/core";


const logger = createLogger({ service: "web", module: "api.admin.fee-config" });

const PatchBodySchema = z.object({
  model: z.enum(["on_top", "taken_out"]).optional(),
  pctBps: z.number().int().min(0).max(10000).optional(),
  sellerOnboardingMode: z.enum(["open", "invite_only", "approval_only"]).optional(),
}).refine(
  (d) => d.model !== undefined || d.pctBps !== undefined || d.sellerOnboardingMode !== undefined,
  { message: "At least one field is required" },
);

export async function GET(): Promise<NextResponse> {
  const gate = await requireAdminApi(["admin.fee_config.manage", "admin.recruitment.manage"]);
  if (!gate.ok) return gate.response;

  try {
    const repo = createAdminRepository(getDb());
    const config = await repo.getFeeConfig();
    return NextResponse.json({
      ok: true,
      data: config ?? { model: "taken_out", pctBps: 1000, sellerOnboardingMode: "open" },
    });
  } catch (err) {
    logger.error("GET /api/v1/admin/fee-config failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Failed" } },
      { status: 500 },
    );
  }
}

export async function PATCH(req: NextRequest): Promise<NextResponse> {
  const gate = await requireAdminApi(["admin.fee_config.manage", "admin.recruitment.manage"]);
  if (!gate.ok) return gate.response;
  const { session } = gate;

  const parsed = PatchBodySchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: { code: "BAD_REQUEST", message: "At least one field (model, pctBps, sellerOnboardingMode) is required" } },
      { status: 400 },
    );
  }

  const touchesFeeFields = parsed.data.model !== undefined || parsed.data.pctBps !== undefined;
  if (touchesFeeFields && !hasAdminPermission(session.identity.user.adminRoles, "admin.fee_config.manage")) {
    return NextResponse.json(
      { ok: false, error: { code: "INSUFFICIENT_ADMIN_ROLE", message: "Your admin role does not have permission to modify fee configuration." } },
      { status: 403 },
    );
  }

  const actorId = session.identity.user.id;
  const db = getDb();

  try {
    const repo = createAdminRepository(db);
    // Merge with existing config so partial PATCH doesn't erase other fields
    const existing = await repo.getFeeConfig();
    const merged = {
      model: parsed.data.model ?? existing?.model ?? "taken_out" as const,
      pctBps: parsed.data.pctBps ?? existing?.pctBps ?? 1000,
      sellerOnboardingMode: parsed.data.sellerOnboardingMode ?? existing?.sellerOnboardingMode ?? "open" as const,
    };
    const row = await repo.upsertFeeConfig(merged, actorId);
    await invalidateFeeConfigCache();

    await db.insert(auditLog).values({
      id: newUlid(),
      actorId,
      action: "fee_config.update",
      resourceType: "fee_config",
      resourceId: "singleton",
      metadata: merged,
      at: Date.now(),
    });

    return NextResponse.json({ ok: true, data: row });
  } catch (err) {
    logger.error("PATCH /api/v1/admin/fee-config failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Failed to update fee config" } },
      { status: 500 },
    );
  }
}
