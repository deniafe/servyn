import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getClientIp } from "@servyn/observability";
import { createApiLogger, enforceRateLimit } from "@/lib/api-guard";
import { getCurrentIdentity } from "@/lib/auth";

const logger = createApiLogger("ai-match.feedback");

const FeedbackSchema = z.object({
  helpful: z.boolean(),
  query: z.string().max(400).optional(),
  comment: z.string().max(500).optional(),
  matchSource: z.enum(["ai", "classic"]).optional(),
});

export async function POST(req: NextRequest): Promise<NextResponse> {
  const current = await getCurrentIdentity();
  if (current?.impersonatedBy) {
    return NextResponse.json(
      { ok: false, error: { code: "IMPERSONATION_READ_ONLY", message: "This action is disabled during read-only impersonation." } },
      { status: 403 },
    );
  }

  const ip = getClientIp(req);
  const rateLimitError = await enforceRateLimit("aiMatch", ip);
  if (rateLimitError) return rateLimitError;

  const body: unknown = await req.json().catch(() => null);
  const parsed = FeedbackSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid feedback payload",
        },
      },
      { status: 400 },
    );
  }

  logger.info("ai_match_feedback_received", {
    helpful: parsed.data.helpful,
    matchSource: parsed.data.matchSource ?? "ai",
    hasComment: Boolean(parsed.data.comment?.trim()),
    queryLength: parsed.data.query?.length ?? 0,
  });

  return NextResponse.json({ ok: true });
}
