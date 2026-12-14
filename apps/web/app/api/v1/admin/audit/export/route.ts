import "server-only";
import { NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { createAdminRepository } from "@servyn/domain-admin";
import { createLogger } from "@servyn/observability";
import { requireAdminApi } from "@/lib/admin-auth";
import { inngest } from "@/inngest/client";


const logger = createLogger({ service: "web", module: "api.admin.audit.export" });

export async function POST(): Promise<NextResponse> {
  const gate = await requireAdminApi("admin.audit.read");
  if (!gate.ok) return gate.response;
  const { session } = gate;

  const actorId = session.identity.user.id;
  const now = new Date();
  const ninetyDaysAgo = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);

  try {
    const repo = createAdminRepository(getDb());
    const job = await repo.insertExportJob({
      vendorId: actorId,
      kind: "audit_log",
      format: "csv",
      state: "pending",
      rangeFrom: ninetyDaysAgo,
      rangeTo: now,
      createdAt: now,
      updatedAt: now,
    });
    try {
      await inngest.send({
        name: "admin/audit.export",
        data: { jobId: job.id as string, actorId },
      });
    } catch {
      // Non-fatal if Inngest dev server is not running
    }
    return NextResponse.json({ ok: true, data: { jobId: job.id } });
  } catch (err) {
    logger.error("POST /api/v1/admin/audit/export failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Failed to trigger export" } },
      { status: 500 },
    );
  }
}
