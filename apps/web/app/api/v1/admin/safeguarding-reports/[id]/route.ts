import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { createAdminRepository } from "@servyn/domain-admin";
import { createSafeguardingService } from "@servyn/domain-identity";
import { SafeguardingReportStateUpdateSchema } from "@servyn/shared";
import { createLogger } from "@servyn/observability";
import { requireAdminPermission } from "@/lib/auth";
import { enforceRateLimit } from "@/lib/api-guard";

const logger = createLogger({ service: "web", module: "api.admin.safeguarding-reports.id" });

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const gate = await requireAdminPermission("admin.safety.manage");
  if (!gate.allowed) {
    return NextResponse.json(
      { ok: false, error: { code: "FORBIDDEN", message: "Admin role required." } },
      { status: 403 },
    );
  }

  const rateLimited = await enforceRateLimit("api", gate.session.identity.user.id as string);
  if (rateLimited) return rateLimited;

  const { id } = await params;
  if (!id) {
    return NextResponse.json(
      { ok: false, error: { code: "VALIDATION_ERROR", message: "Report ID required." } },
      { status: 400 },
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: { code: "VALIDATION_ERROR", message: "Invalid JSON." } },
      { status: 400 },
    );
  }

  const parsed = SafeguardingReportStateUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "VALIDATION_ERROR",
          message: parsed.error.issues[0]?.message ?? "Invalid state transition.",
        },
      },
      { status: 422 },
    );
  }

  try {
    const db = getDb();
    const service = createSafeguardingService(db);
    const updated = await service.updateReportState(id, parsed.data.state);

    await createAdminRepository(db).insertAuditLogEntry({
      actorId: gate.session.identity.user.id,
      action: "safeguarding_report.state_updated",
      resourceType: "safeguarding_report",
      resourceId: id,
      metadata: { newState: parsed.data.state },
      at: Date.now(),
    });

    logger.info("admin safeguarding report state updated", {
      reportId: id,
      newState: parsed.data.state,
      adminId: gate.session.identity.user.id,
    });

    return NextResponse.json({ ok: true, data: updated });
  } catch (err) {
    logger.error("admin safeguarding report state update failed", {
      reportId: id,
      error: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Could not update report state." } },
      { status: 500 },
    );
  }
}
