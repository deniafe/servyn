import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { createMessagingRepository, type SubjectKind } from "@servyn/domain-messaging";
import { createAdminRepository } from "@servyn/domain-admin";
import { createLogger } from "@servyn/observability";
import { appErrorResponse } from "@/lib/api-guard";
import { requireAdminApi } from "@/lib/admin-auth";

const logger = createLogger({ service: "web", module: "api.admin.reports" });

const VALID_STATES = ["open", "reviewed", "dismissed"] as const;
const VALID_KINDS = ["vendor", "listing", "review", "message", "user"] as const;

function parseState(val: string | null): "open" | "reviewed" | "dismissed" | undefined {
  return VALID_STATES.find((s) => s === val);
}

function parseSubjectKind(val: string | null): SubjectKind | undefined {
  return VALID_KINDS.find((k) => k === val);
}

function maskEmail(email: string): string {
  const atIdx = email.indexOf("@");
  if (atIdx <= 0) return "***";
  const local = email.slice(0, atIdx);
  const domain = email.slice(atIdx + 1);
  const prefix = local.slice(0, Math.min(2, local.length));
  return `${prefix}***@${domain}`;
}

/** GET /api/v1/admin/reports — list user abuse reports with cursor pagination */
export async function GET(req: NextRequest): Promise<NextResponse> {
  const gate = await requireAdminApi("admin.reports.read");
  if (!gate.ok) return gate.response;

  const state = parseState(req.nextUrl.searchParams.get("state"));
  const subjectKind = parseSubjectKind(req.nextUrl.searchParams.get("subjectKind"));
  const cursor = req.nextUrl.searchParams.get("cursor") ?? undefined;
  const unmask = req.nextUrl.searchParams.get("unmask") === "true";
  const limitParam = req.nextUrl.searchParams.get("limit");
  const limit = limitParam ? Math.min(parseInt(limitParam, 10) || 25, 100) : 25;

  try {
    const db = getDb();
    const { items, nextCursor } = await createMessagingRepository(db).findUserReports({
      state,
      subjectKind,
      cursor,
      limit,
    });

    if (unmask && items.length > 0) {
      await createAdminRepository(db).insertAuditLogEntry({
        actorId: gate.session.identity.user.id,
        action: "admin.pii_access",
        resourceType: "user_report",
        resourceId: items.map((r) => r.id).join(",").slice(0, 200),
        metadata: { count: items.length, route: "/api/v1/admin/reports" },
        at: Date.now(),
      });
    }

    const data = items.map((r) => ({
      id: r.id,
      reporterId: r.reporterId,
      reporterEmail: unmask ? r.reporterEmail : maskEmail(r.reporterEmail),
      subjectKind: r.subjectKind,
      subjectId: r.subjectId,
      reason: r.reason,
      detail: r.detail,
      state: r.state,
      createdAt: r.createdAt.toISOString(),
    }));

    return NextResponse.json({ ok: true, data: { reports: data, nextCursor } });
  } catch (err) {
    logger.error("admin_reports_get_error", {
      actorId: gate.session.identity.user.id,
      error: err instanceof Error ? err.message : String(err),
    });
    return appErrorResponse(err);
  }
}
