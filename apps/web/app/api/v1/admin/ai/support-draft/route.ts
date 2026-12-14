import "server-only";
import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod/v4";
import { AppError, asSupportTicketId } from "@servyn/core";
import { getDb } from "@servyn/db";
import { createAdminRepository } from "@servyn/domain-admin";
import {
  ADMIN_SUPPORT_DRAFT_JSON_SCHEMA,
  ADMIN_SUPPORT_DRAFT_SYSTEM,
  AdminSupportDraftSchema,
  adminSupportDraftPrompt,
  getLlmProvider,
} from "@servyn/ai";
import { createLogger } from "@servyn/observability";
import { requireAdminApi } from "@/lib/admin-auth";
import { enforceRateLimit } from "@/lib/api-guard";

const logger = createLogger({ service: "web", module: "api.admin.ai.support-draft" });

const RequestBodySchema = z.object({
  ticketId: z.string().min(1),
});

export async function POST(req: NextRequest): Promise<NextResponse> {
  const gate = await requireAdminApi("admin.support.read");
  if (!gate.ok) return gate.response;

  const rateLimited = await enforceRateLimit("api", gate.session.identity.user.id as string);
  if (rateLimited) return rateLimited;

  let body: z.infer<typeof RequestBodySchema>;
  try {
    body = RequestBodySchema.parse(await req.json());
  } catch {
    return NextResponse.json(
      { ok: false, error: { code: "VALIDATION_ERROR", message: "Valid ticketId is required" } },
      { status: 400 },
    );
  }

  try {
    const repo = createAdminRepository(getDb());
    const ticket = await repo.findSupportTicketById(asSupportTicketId(body.ticketId));
    if (!ticket) {
      return NextResponse.json(
        { ok: false, error: { code: "NOT_FOUND", message: "Support ticket not found" } },
        { status: 404 },
      );
    }

    const llm = getLlmProvider();
    const result = await llm.generateObject({
      system: ADMIN_SUPPORT_DRAFT_SYSTEM,
      prompt: adminSupportDraftPrompt({
        subject: ticket.subject,
        body: ticket.body,
        queue: ticket.queue,
        state: ticket.state,
        notes: ticket.notes.map((n) => ({ text: n.text, createdAt: n.createdAt })),
      }),
      schema: AdminSupportDraftSchema,
      jsonSchema: ADMIN_SUPPORT_DRAFT_JSON_SCHEMA,
      maxTokens: 900,
    });

    return NextResponse.json({ ok: true, data: result.object });
  } catch (err) {
    if (err instanceof AppError && err.code === "LLM_UNAVAILABLE") {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "LLM_UNAVAILABLE",
            message: "Gemini AI is currently busy or not configured. Please draft manually or retry shortly.",
          },
        },
        { status: 503 },
      );
    }

    logger.error("POST /api/v1/admin/ai/support-draft failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Failed to generate support draft" } },
      { status: 500 },
    );
  }
}
