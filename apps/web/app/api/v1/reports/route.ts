import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { createMessagingRepository } from "@servyn/domain-messaging";
import { createAdminRepository } from "@servyn/domain-admin";
import { asConversationId } from "@servyn/core";
import { CreateUserReportInputSchema } from "@servyn/shared";
import { createLogger } from "@servyn/observability";
import { enforceRateLimit, appErrorResponse } from "@/lib/api-guard";
import { getCurrentIdentity } from "@/lib/auth";

const logger = createLogger({ service: "web", module: "api.reports" });

/** POST /api/v1/reports — submit an abuse report */
export async function POST(req: NextRequest): Promise<NextResponse> {
  const session = await getCurrentIdentity();
  if (!session) {
    return NextResponse.json(
      { ok: false, error: { code: "UNAUTHORIZED", message: "Sign in required." } },
      { status: 401 },
    );
  }
  if (session.impersonatedBy) {
    return NextResponse.json(
      { ok: false, error: { code: "FORBIDDEN", message: "This action is disabled during read-only impersonation." } },
      { status: 403 },
    );
  }
  const userId = session.identity.user.id as string;

  const rateLimited = await enforceRateLimit("report", userId);
  if (rateLimited) return rateLimited;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: { code: "VALIDATION_ERROR", message: "Invalid JSON." } },
      { status: 400 },
    );
  }

  const parsed = CreateUserReportInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "VALIDATION_ERROR",
          message: parsed.error.issues[0]?.message ?? "Invalid report data.",
        },
      },
      { status: 422 },
    );
  }

  const { subjectKind, subjectId, reason, detail } = parsed.data;

  // Reporter cannot report themselves
  if (subjectKind === "user" && subjectId === userId) {
    return NextResponse.json(
      { ok: false, error: { code: "VALIDATION_ERROR", message: "You cannot report yourself." } },
      { status: 400 },
    );
  }

  try {
    const db = getDb();
    const messagingRepo = createMessagingRepository(db);
    const adminRepo = createAdminRepository(db);

    // Insert structured report
    const report = await messagingRepo.insertUserReport({
      reporterId: userId,
      subjectKind,
      subjectId,
      reason,
      detail,
    });

    // If reporting a message/conversation, hold the conversation for retention
    if (subjectKind === "message") {
      try {
        // subjectId for a message report is the conversationId
        await messagingRepo.setConversationRetentionHeld(
          asConversationId(subjectId),
          true,
        );
      } catch (retentionErr) {
        // Non-fatal: conversation may not exist (e.g. already purged)
        logger.warn("retention_hold_failed", {
          conversationId: subjectId,
          error: retentionErr instanceof Error ? retentionErr.message : String(retentionErr),
        });
      }
    }

    // Write audit log entry
    await adminRepo.insertAuditLogEntry({
      actorId: userId,
      action: "user.report",
      resourceType: subjectKind,
      resourceId: subjectId,
      metadata: { reportId: report.id, reason },
      at: Date.now(),
    });

    // For vendor/listing/user/message reports: surface in the support queue as a ticket
    if (
      subjectKind === "vendor" ||
      subjectKind === "listing" ||
      subjectKind === "user" ||
      subjectKind === "message"
    ) {
      try {
        await adminRepo.insertSupportTicket({
          userId,
          subject: `${subjectKind.charAt(0).toUpperCase() + subjectKind.slice(1)} report: ${reason.replace(/_/g, " ")}`,
          state: "open",
          queue: "listing_reports",
          body: detail ?? null,
          notes: [
            {
              id: `report-${report.id}`,
              adminId: "system",
              text: `User report filed (${subjectKind}: ${subjectId}) — reason: ${reason.replace(/_/g, " ")}.`,
              createdAt: new Date().toISOString(),
              reportId: report.id,
              subjectKind,
              subjectId,
            },
          ],
          createdAt: new Date(),
          updatedAt: new Date(),
        });
      } catch (ticketErr) {
        // Non-fatal: audit log already written, report inserted
        logger.warn("support_ticket_creation_failed", {
          reportId: report.id,
          error: ticketErr instanceof Error ? ticketErr.message : String(ticketErr),
        });
      }
    }

    logger.info("user_report_submitted", {
      reportId: report.id,
      reporterId: userId,
      subjectKind,
      subjectId,
    });

    return NextResponse.json({ ok: true, data: { reportId: report.id } }, { status: 201 });
  } catch (err) {
    logger.error("report_post_error", {
      userId,
      error: err instanceof Error ? err.message : String(err),
    });
    return appErrorResponse(err);
  }
}
