import { NextResponse } from "next/server";
import { AppError } from "@servyn/core";
import { checkRateLimit, createLogger, type RateLimitBucket } from "@servyn/observability";

export function createApiLogger(module: string) {
  return createLogger({ service: "web", module });
}

export async function enforceRateLimit(
  bucket: RateLimitBucket,
  identifier: string,
): Promise<NextResponse | null> {
  const result = await checkRateLimit(bucket, identifier);
  if (result.allowed) {
    return null;
  }

  return NextResponse.json(
    {
      ok: false,
      error: {
        code: "RATE_LIMITED",
        message: "Too many requests. Please try again shortly.",
      },
    },
    {
      status: 429,
      headers: {
        "Retry-After": String(result.retryAfterSeconds),
        "X-RateLimit-Limit": String(result.limit),
        "X-RateLimit-Remaining": "0",
      },
    },
  );
}

/**
 * Serialise a thrown error (domain AppError expected) into the standard
 * `{ ok: false, error: { code, message } }` shape with its HTTP status.
 */
export function appErrorResponse(err: unknown): NextResponse {
  if (err instanceof AppError) {
    return NextResponse.json({ ok: false, error: err.toJSON() }, { status: err.httpStatus });
  }
  return NextResponse.json(
    {
      ok: false,
      error: { code: "INTERNAL_ERROR", message: "Something went wrong. Please try again." },
    },
    { status: 500 },
  );
}
