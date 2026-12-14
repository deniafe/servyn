import "server-only";
import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod/v4";
import { AppError, asDisputeId } from "@servyn/core";
import { getDb } from "@servyn/db";
import { createDisputesRepository } from "@servyn/domain-disputes";
import { createBookingRepository } from "@servyn/domain-booking";
import {
  ADMIN_DISPUTE_SUMMARY_JSON_SCHEMA,
  ADMIN_DISPUTE_SUMMARY_SYSTEM,
  AdminDisputeSummarySchema,
  adminDisputeSummaryPrompt,
  getLlmProvider,
} from "@servyn/ai";
import { createLogger } from "@servyn/observability";
import { requireAdminApi } from "@/lib/admin-auth";
import { enforceRateLimit } from "@/lib/api-guard";

const logger = createLogger({ service: "web", module: "api.admin.ai.dispute-summary" });

const RequestBodySchema = z.object({
  disputeId: z.string().min(1),
});

export async function POST(req: NextRequest): Promise<NextResponse> {
  const gate = await requireAdminApi("admin.disputes.resolve");
  if (!gate.ok) return gate.response;

  const rateLimited = await enforceRateLimit("api", gate.session.identity.user.id as string);
  if (rateLimited) return rateLimited;

  let body: z.infer<typeof RequestBodySchema>;
  try {
    body = RequestBodySchema.parse(await req.json());
  } catch {
    return NextResponse.json(
      { ok: false, error: { code: "VALIDATION_ERROR", message: "Valid disputeId is required" } },
      { status: 400 },
    );
  }

  try {
    const db = getDb();
    const disputesRepo = createDisputesRepository(db);
    const detail = await disputesRepo.findDisputeDetailForAdmin(asDisputeId(body.disputeId));
    if (!detail) {
      return NextResponse.json(
        { ok: false, error: { code: "NOT_FOUND", message: "Dispute not found" } },
        { status: 404 },
      );
    }

    const bookingRepo = createBookingRepository(db);
    const events = await bookingRepo.findBookingEventsByBookingId(detail.bookingId);

    const llm = getLlmProvider();
    const result = await llm.generateObject({
      system: ADMIN_DISPUTE_SUMMARY_SYSTEM,
      prompt: adminDisputeSummaryPrompt({
        reason: detail.reason,
        description: detail.description,
        serviceTitle: detail.serviceTitle,
        amountMinor: detail.amountMinor,
        paymentState: detail.payment?.state ?? null,
        scheduledAt: detail.scheduledAt.toISOString(),
        openedAt: detail.openedAt.toISOString(),
        evidence: detail.evidenceList.map((e) => ({
          kind: e.kind,
          body: e.body,
          createdAt: e.createdAt.toISOString(),
        })),
        bookingEvents: events.map((ev) => ({
          status: ev.status,
          at: ev.at,
          reason: ev.metadata?.reason ?? null,
        })),
      }),
      schema: AdminDisputeSummarySchema,
      jsonSchema: ADMIN_DISPUTE_SUMMARY_JSON_SCHEMA,
      maxTokens: 1000,
    });

    return NextResponse.json({ ok: true, data: result.object });
  } catch (err) {
    if (err instanceof AppError && err.code === "LLM_UNAVAILABLE") {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "LLM_UNAVAILABLE",
            message: "Gemini AI is currently busy or not configured. Please review evidence manually or retry shortly.",
          },
        },
        { status: 503 },
      );
    }

    logger.error("POST /api/v1/admin/ai/dispute-summary failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Failed to summarize dispute" } },
      { status: 500 },
    );
  }
}
