import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { createSafeguardingService } from "@servyn/domain-identity";
import { createLogger } from "@servyn/observability";
import { requireAdminPermission } from "@/lib/auth";
import { enforceRateLimit } from "@/lib/api-guard";
import { z } from "zod";

const logger = createLogger({ service: "web", module: "api.admin.safeguarding-reports" });

const StateFilterSchema = z
  .enum(["open", "under_review", "resolved", "closed"])
  .optional();

export async function GET(req: NextRequest): Promise<NextResponse> {
  const gate = await requireAdminPermission("admin.safety.manage");
  if (!gate.allowed) {
    return NextResponse.json(
      { ok: false, error: { code: "FORBIDDEN", message: "Admin role required." } },
      { status: 403 },
    );
  }

  const rateLimited = await enforceRateLimit("api", gate.session.identity.user.id as string);
  if (rateLimited) return rateLimited;

  const { searchParams } = new URL(req.url);
  const stateParsed = StateFilterSchema.safeParse(searchParams.get("state") ?? undefined);

  try {
    const db = getDb();
    const service = createSafeguardingService(db);
    const reports = await service.listForAdmin(
      stateParsed.success && stateParsed.data
        ? { state: stateParsed.data }
        : undefined,
    );
    return NextResponse.json({ ok: true, data: { reports } });
  } catch (err) {
    logger.error("admin safeguarding reports list failed", {
      error: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Could not fetch reports." } },
      { status: 500 },
    );
  }
}
