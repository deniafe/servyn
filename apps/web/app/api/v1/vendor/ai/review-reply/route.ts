import "server-only";
import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod/v4";
import { AppError, asReviewId } from "@servyn/core";
import { getDb } from "@servyn/db";
import { createReviewsRepository } from "@servyn/domain-reviews";
import {
  VENDOR_REVIEW_REPLY_JSON_SCHEMA,
  VENDOR_REVIEW_REPLY_SYSTEM,
  VendorReviewReplyDraftSchema,
  getLlmProvider,
  vendorReviewReplyPrompt,
} from "@servyn/ai";
import { createLogger } from "@servyn/observability";
import { getCurrentIdentity } from "@/lib/auth";
import { enforceRateLimit } from "@/lib/api-guard";

const logger = createLogger({ service: "web", module: "api.vendor.ai.review-reply" });

const RequestBodySchema = z.object({
  reviewId: z.string().min(1),
  tone: z.enum(["warm", "professional", "empathetic"]).default("warm"),
});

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
      {
        ok: false,
        error: {
          code: "IMPERSONATION_FORBIDDEN",
          message: "AI assistants are disabled during impersonation.",
        },
      },
      { status: 403 },
    );
  }

  const vendor = session.identity.vendorProfile;
  if (!vendor) {
    return NextResponse.json(
      { ok: false, error: { code: "FORBIDDEN", message: "Vendor profile required." } },
      { status: 403 },
    );
  }

  const rateLimited = await enforceRateLimit("api", session.identity.user.id as string);
  if (rateLimited) return rateLimited;

  let body: z.infer<typeof RequestBodySchema>;
  try {
    body = RequestBodySchema.parse(await req.json());
  } catch {
    return NextResponse.json(
      { ok: false, error: { code: "VALIDATION_ERROR", message: "Valid reviewId is required." } },
      { status: 400 },
    );
  }

  try {
    const repo = createReviewsRepository(getDb());
    const review = await repo.findReviewById(asReviewId(body.reviewId));

    if (!review || review.vendorId !== vendor.id) {
      return NextResponse.json(
        { ok: false, error: { code: "NOT_FOUND", message: "Review not found." } },
        { status: 404 },
      );
    }

    const llm = getLlmProvider();
    const result = await llm.generateObject({
      system: VENDOR_REVIEW_REPLY_SYSTEM,
      prompt: vendorReviewReplyPrompt({
        rating: review.rating,
        reviewBody: review.body,
        tone: body.tone,
        businessName: vendor.businessName ?? undefined,
      }),
      schema: VendorReviewReplyDraftSchema,
      jsonSchema: VENDOR_REVIEW_REPLY_JSON_SCHEMA,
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
            message: "Gemini AI is currently busy or not configured. Please write your reply manually.",
          },
        },
        { status: 503 },
      );
    }

    logger.error("POST /api/v1/vendor/ai/review-reply failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Failed to draft review reply." } },
      { status: 500 },
    );
  }
}
