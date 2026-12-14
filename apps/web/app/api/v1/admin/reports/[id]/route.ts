import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { createMessagingRepository } from "@servyn/domain-messaging";
import { createAdminRepository } from "@servyn/domain-admin";
import { UpdateUserReportInputSchema } from "@servyn/shared";
import { createLogger } from "@servyn/observability";
import { appErrorResponse } from "@/lib/api-guard";
import { requireAdminApi } from "@/lib/admin-auth";

const logger = createLogger({ service: "web", module: "api.admin.reports.update" });

/** PATCH /api/v1/admin/reports/[id] — update report state */
export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const gate = await requireAdminApi("admin.reports.write");
  if (!gate.ok) return gate.response;

  const { id } = await context.params;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: { code: "VALIDATION_ERROR", message: "Invalid JSON." } },
      { status: 400 },
    );
  }

  const parsed = UpdateUserReportInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "VALIDATION_ERROR",
          message: parsed.error.issues[0]?.message ?? "Invalid update data.",
        },
      },
      { status: 422 },
    );
  }

  try {
    const db = getDb();
    const messagingRepo = createMessagingRepository(db);

    const existing = await messagingRepo.findUserReportById(id);
    if (!existing) {
      return NextResponse.json(
        { ok: false, error: { code: "NOT_FOUND", message: "Report not found." } },
        { status: 404 },
      );
    }

    const updated = await messagingRepo.updateUserReportState(id, parsed.data.state);

    await createAdminRepository(db).insertAuditLogEntry({
      actorId: gate.session.identity.user.id,
      action: "admin.report.update",
      resourceType: "user_report",
      resourceId: id,
      metadata: {
        state: parsed.data.state,
        ...(parsed.data.adminNote ? { adminNote: parsed.data.adminNote } : {}),
      },
      at: Date.now(),
    });

    logger.info("admin_report_updated", {
      reportId: id,
      state: parsed.data.state,
      actorId: gate.session.identity.user.id,
    });

    return NextResponse.json({
      ok: true,
      data: {
        id: updated.id,
        state: updated.state,
        updatedAt: updated.updatedAt.toISOString(),
      },
    });
  } catch (err) {
    logger.error("admin_report_patch_error", {
      id,
      actorId: gate.session.identity.user.id,
      error: err instanceof Error ? err.message : String(err),
    });
    return appErrorResponse(err);
  }
}
