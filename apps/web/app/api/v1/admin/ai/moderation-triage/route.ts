import "server-only";
import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod/v4";
import { AppError } from "@servyn/core";
import { getDb } from "@servyn/db";
import { createAdminRepository } from "@servyn/domain-admin";
import {
  ADMIN_MODERATION_TRIAGE_JSON_SCHEMA,
  ADMIN_MODERATION_TRIAGE_SYSTEM,
  AdminModerationTriageSchema,
  adminModerationTriagePrompt,
  getLlmProvider,
} from "@servyn/ai";
import { hasAdminPermission } from "@servyn/shared";
import { createLogger } from "@servyn/observability";
import { requireAdminApi } from "@/lib/admin-auth";
import { enforceRateLimit } from "@/lib/api-guard";

const logger = createLogger({ service: "web", module: "api.admin.ai.moderation-triage" });

const RequestBodySchema = z.object({
  kind: z.enum(["review", "service", "product"]),
  id: z.string().min(1),
});

export async function POST(req: NextRequest): Promise<NextResponse> {
  const gate = await requireAdminApi(["admin.reviews.moderate", "admin.listings.moderate"]);
  if (!gate.ok) return gate.response;

  let body: z.infer<typeof RequestBodySchema>;
  try {
    body = RequestBodySchema.parse(await req.json());
  } catch {
    return NextResponse.json(
      { ok: false, error: { code: "VALIDATION_ERROR", message: "Valid kind and id are required" } },
      { status: 400 },
    );
  }

  const roles = gate.session.identity.user.adminRoles ?? [];
  const requiredPerm =
    body.kind === "review" ? "admin.reviews.moderate" : "admin.listings.moderate";
  if (!hasAdminPermission(roles, requiredPerm)) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "INSUFFICIENT_ADMIN_ROLE",
          message: "Your admin role does not have permission for this moderation type.",
        },
      },
      { status: 403 },
    );
  }

  const rateLimited = await enforceRateLimit("api", gate.session.identity.user.id as string);
  if (rateLimited) return rateLimited;

  try {
    const repo = createAdminRepository(getDb());
    const triageInput = await repo.findModerationTriageItem(body.kind, body.id);

    if (!triageInput) {
      return NextResponse.json(
        { ok: false, error: { code: "NOT_FOUND", message: "Item not found" } },
        { status: 404 },
      );
    }

    const llm = getLlmProvider();
    const result = await llm.generateObject({
      system: ADMIN_MODERATION_TRIAGE_SYSTEM,
      prompt: adminModerationTriagePrompt(triageInput),
      schema: AdminModerationTriageSchema,
      jsonSchema: ADMIN_MODERATION_TRIAGE_JSON_SCHEMA,
      maxTokens: 700,
    });

    return NextResponse.json({ ok: true, data: result.object });
  } catch (err) {
    if (err instanceof AppError && err.code === "LLM_UNAVAILABLE") {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "LLM_UNAVAILABLE",
            message: "Gemini AI is currently busy or not configured. Please moderate manually or retry shortly.",
          },
        },
        { status: 503 },
      );
    }

    logger.error("POST /api/v1/admin/ai/moderation-triage failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Failed to run moderation triage" } },
      { status: 500 },
    );
  }
}
