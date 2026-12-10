import { NextResponse, type NextRequest } from "next/server";
import { getLlmProvider } from "@servyn/ai";
import { getDb } from "@servyn/db";
import { searchServices } from "@servyn/domain-catalog";
import { aiMatch } from "@servyn/domain-discovery";
import { getClientIp, verifyTurnstileToken } from "@servyn/observability";
import { AiMatchRequestSchema, AiMatchResponseSchema } from "@servyn/shared";
import { createApiLogger, enforceRateLimit } from "@/lib/api-guard";
import { getCurrentIdentity } from "@/lib/auth";
import { resolvePostcode } from "@/lib/geo/postcodes";

const logger = createApiLogger("ai-match");

function parseMaxTokens(): number {
  const raw = process.env["AI_MATCH_MAX_TOKENS"];
  if (!raw) return 800;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 800;
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const ip = getClientIp(req);
  const rateLimitError = await enforceRateLimit("aiMatch", ip);
  if (rateLimitError) return rateLimitError;

  const body: unknown = await req.json().catch(() => null);
  const parsed = AiMatchRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid AI Match request",
          issues: parsed.error.issues,
        },
      },
      { status: 400 },
    );
  }

  const turnstile = await verifyTurnstileToken(parsed.data.turnstileToken, ip);
  if (!turnstile.success) {
    logger.warn("turnstile verification failed", { errorCodes: turnstile.errorCodes });
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "FORBIDDEN",
          message: "Bot verification failed. Please try again.",
        },
      },
      { status: 403 },
    );
  }

  const geoPoint = parsed.data.location
    ? await resolvePostcode(parsed.data.location)
    : null;

  const current = await getCurrentIdentity();
  const hasConsent = current
    ? current.identity.user.consentPreferences?.ai_match === true
    : req.headers.get("x-sv-ai-consent") === "1";

  try {
    const db = getDb();
    const result = await aiMatch({
      query: parsed.data.q,
      geoPoint,
      categorySlug: parsed.data.categorySlug,
      hasConsent,
      provider: getLlmProvider(),
      db,
      maxTokens: parseMaxTokens(),
      classicSearch: async ({ q, category, geoPoint: gp, limit }) => {
        const res = await searchServices(
          db,
          {
            q,
            category,
            page: 1,
            limit,
            verifiedOnly: false,
            availableThisWeek: false,
          },
          gp,
        );
        return res.results;
      },
    });

    const validated = AiMatchResponseSchema.parse(result);
    return NextResponse.json(validated, {
      headers: {
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    logger.error("aiMatch route failed", {
      error: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "INTERNAL_ERROR",
          message: "AI Match is temporarily unavailable.",
        },
      },
      { status: 500 },
    );
  }
}
