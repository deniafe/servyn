import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { asBookingId } from "@servyn/core";
import { getDb } from "@servyn/db";
import { createAdminRepository } from "@servyn/domain-admin";
import { createBookingRepository } from "@servyn/domain-booking";
import { createSafeguardingService } from "@servyn/domain-identity";
import { createMessagingRepository } from "@servyn/domain-messaging";
import { SafeguardingReportSchema } from "@servyn/shared";
import { createLogger, getClientIp, verifyTurnstileToken } from "@servyn/observability";
import { requireAuth } from "@/lib/auth";
import { enforceRateLimit, appErrorResponse } from "@/lib/api-guard";
import { inngest } from "@/inngest/client";

const logger = createLogger({ service: "web", module: "api.safeguarding-reports" });

const SafeguardingReportRequestSchema = SafeguardingReportSchema.extend({
  turnstileToken: z.string().optional(),
});

export async function POST(req: NextRequest): Promise<NextResponse> {
  const session = await requireAuth();

  const rateLimited = await enforceRateLimit(
    "safeguardingReport",
    session.identity.user.id as string,
  );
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

  const parsed = SafeguardingReportRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "VALIDATION_ERROR",
          message: parsed.error.issues[0]?.message ?? "Invalid safeguarding report data.",
        },
      },
      { status: 422 },
    );
  }

  const turnstile = await verifyTurnstileToken(parsed.data.turnstileToken, getClientIp(req));
  if (!turnstile.success) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "BOT_CHECK_FAILED",
          message: "Security check failed. Please try again.",
        },
      },
      { status: 400 },
    );
  }

  try {
    const db = getDb();
    const booking = await createBookingRepository(db).findBookingById(
      asBookingId(parsed.data.bookingId),
    );
    if (!booking) {
      return NextResponse.json(
        { ok: false, error: { code: "NOT_FOUND", message: "Booking not found." } },
        { status: 404 },
      );
    }

    const userId = session.identity.user.id as string;
    const vendorId = session.identity.vendorProfile?.id as string | undefined;
    const isParticipant =
      (booking.customerId as string) === userId ||
      (vendorId !== undefined && (booking.vendorId as string) === vendorId) ||
      session.identity.user.isAdmin;

    if (!isParticipant) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "FORBIDDEN",
            message: "You can only file a safeguarding report for your own bookings.",
          },
        },
        { status: 403 },
      );
    }

    const service = createSafeguardingService(db);

    const report = await service.submitReport({
      bookingId: parsed.data.bookingId,
      description: parsed.data.description,
      reporterId: userId,
    });

    // U32: Hold the booking's conversation for retention when a safeguarding report is filed
    try {
      const messagingRepo = createMessagingRepository(db);
      const conversation = await messagingRepo.findConversationByBookingId(
        asBookingId(parsed.data.bookingId),
      );
      if (conversation) {
        await messagingRepo.setConversationRetentionHeld(conversation.id, true);
      }
    } catch (retentionErr) {
      // Non-fatal — the report is saved regardless
      logger.warn("safeguarding retention hold failed", {
        bookingId: parsed.data.bookingId,
        error: retentionErr instanceof Error ? retentionErr.message : String(retentionErr),
      });
    }

    await createAdminRepository(db).insertAuditLogEntry({
      actorId: session.identity.user.id,
      action: "safeguarding_report.created",
      resourceType: "safeguarding_report",
      resourceId: report.id,
      metadata: {
        bookingId: parsed.data.bookingId,
        ...(parsed.data.attachmentKeys?.length
          ? { attachmentCount: parsed.data.attachmentKeys.length }
          : {}),
      },
      at: Date.now(),
    });

    // Notify admin safety queue — does not include report details in the notification body
    try {
      await inngest.send({
        name: "notification/send",
        data: {
          userId,
          eventType: "safeguarding_report_received",
          channels: ["email"],
          email: {
            to: process.env["SERVYN_SAFETY_ALERT_EMAIL"] ?? "safety@servyn.co.uk",
            subject: "New safeguarding report received",
            text: `A new safeguarding report has been received. Log in to review it at ${process.env["NEXT_PUBLIC_APP_URL"] ?? "https://servyn.co.uk"}/admin/safety`,
          },
        },
      });
    } catch (inngestErr) {
      logger.warn("safeguarding admin notification failed", {
        reportId: report.id,
        error: inngestErr instanceof Error ? inngestErr.message : String(inngestErr),
      });
      // Do not fail the request if the notification fails — the report is saved
    }

    logger.info("safeguarding report submitted", {
      reportId: report.id,
      bookingId: parsed.data.bookingId,
      reporterId: session.identity.user.id,
    });

    return NextResponse.json({ ok: true, data: report }, { status: 201 });
  } catch (err) {
    logger.error("safeguarding report submission failed", {
      reporterId: session.identity.user.id,
      error: err instanceof Error ? err.message : String(err),
    });
    return appErrorResponse(err);
  }
}
