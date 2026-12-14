import "server-only";
import { NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { createAdminRepository } from "@servyn/domain-admin";
import { createLogger } from "@servyn/observability";
import { requireAdminApi } from "@/lib/admin-auth";


const logger = createLogger({ service: "web", module: "api.admin.kpi-counts" });

export async function GET(): Promise<NextResponse> {
  const gate = await requireAdminApi("admin.dashboard.read");
  if (!gate.ok) return gate.response;

  try {
    const repo = createAdminRepository(getDb());
    const counts = await repo.getAdminKpiCounts();
    return NextResponse.json({ ok: true, data: counts });
  } catch (err) {
    logger.error("GET /api/v1/admin/kpi-counts failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Failed to fetch KPI counts" } },
      { status: 500 },
    );
  }
}
