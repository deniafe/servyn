import "server-only";
import { type NextRequest, NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { createAdminRepository } from "@servyn/domain-admin";
import { createLogger } from "@servyn/observability";
import { requireAdminApi } from "@/lib/admin-auth";
import { inngest } from "@/inngest/client";

const logger = createLogger({ service: "web", module: "api.admin.audit.export" });

const CSV_FORMULA_PREFIX = /^[=+\-@\t\r]/;

function csvCell(value: string | number | null | undefined): string {
  const str = value == null ? "" : String(value);
  const safe = CSV_FORMULA_PREFIX.test(str) ? `'${str}` : str;
  if (safe.includes(",") || safe.includes('"') || safe.includes("\n") || safe.includes("\r")) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export async function GET(req: NextRequest): Promise<NextResponse> {
  const gate = await requireAdminApi("admin.audit.read");
  if (!gate.ok) return gate.response;

  const { searchParams } = new URL(req.url);
  const resourceType = searchParams.get("resourceType")?.trim() || undefined;
  const actorEmail = searchParams.get("actorEmail")?.trim() || undefined;
  const fromParam = searchParams.get("from")?.trim();
  const toParam = searchParams.get("to")?.trim();

  const fromMs =
    fromParam && /^\d{4}-\d{2}-\d{2}$/.test(fromParam)
      ? Date.parse(`${fromParam}T00:00:00.000Z`)
      : undefined;
  const toMs =
    toParam && /^\d{4}-\d{2}-\d{2}$/.test(toParam)
      ? Date.parse(`${toParam}T23:59:59.999Z`)
      : undefined;

  try {
    const repo = createAdminRepository(getDb());
    const { entries } = await repo.findAuditLogPaginated({
      resourceType: resourceType && resourceType !== "all" ? resourceType : undefined,
      actorEmail,
      fromMs: fromMs !== undefined && Number.isFinite(fromMs) ? fromMs : undefined,
      toMs: toMs !== undefined && Number.isFinite(toMs) ? toMs : undefined,
      limit: 5000,
    });

    const lines = [
      ["id", "at_iso", "actor_id", "actor_email", "action", "resource_type", "resource_id", "metadata"].join(","),
      ...entries.map((e) =>
        [
          csvCell(e.id as string),
          csvCell(new Date(e.at).toISOString()),
          csvCell(e.actorId),
          csvCell(e.actorEmail ?? ""),
          csvCell(e.action),
          csvCell(e.resourceType),
          csvCell(e.resourceId),
          csvCell(e.metadata ? JSON.stringify(e.metadata) : ""),
        ].join(","),
      ),
    ];

    const today = new Date().toISOString().slice(0, 10);
    return new NextResponse(lines.join("\r\n"), {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="servyn-audit-log-${today}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    logger.error("GET /api/v1/admin/audit/export failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Failed to export audit log" } },
      { status: 500 },
    );
  }
}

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
