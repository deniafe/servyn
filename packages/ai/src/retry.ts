import "server-only";
import { createLogger } from "@servyn/observability";

const logger = createLogger({ service: "web", module: "ai.retry" });

export interface GeminiRetryOptions {
  /** Maximum attempts including initial call. Default: 6 (interactive). */
  maxAttempts?: number;
  /** Initial backoff delay in ms. Default: 500ms. */
  baseDelayMs?: number;
  /** Maximum delay cap per wait in ms. Default: 4000ms. */
  maxDelayMs?: number;
  /** Random jitter added per wait (0..jitterMs). Default: 250ms. */
  jitterMs?: number;
  /** Attempt number (1-indexed) after which `useFallbackModel` becomes true. Default: 4 (attempts 5+ use fallback). */
  fallbackAfterAttempt?: number;
  /** Optional sleep override for deterministic unit testing. */
  sleep?: (ms: number) => Promise<void>;
}

/**
 * Longer retry profile for background Inngest jobs where HTTP timeouts do not apply.
 */
export const BACKGROUND_RETRY_OPTS: Required<Omit<GeminiRetryOptions, "sleep">> = {
  maxAttempts: 12,
  baseDelayMs: 1000,
  maxDelayMs: 16000,
  jitterMs: 500,
  fallbackAfterAttempt: 6,
};

const DEFAULT_INTERACTIVE_OPTS: Required<Omit<GeminiRetryOptions, "sleep">> = {
  maxAttempts: 6,
  baseDelayMs: 500,
  maxDelayMs: 4000,
  jitterMs: 250,
  fallbackAfterAttempt: 4,
};

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getErrorStatus(err: unknown): number | null {
  if (typeof err !== "object" || err === null) return null;
  const record = err as Record<string, unknown>;
  if (typeof record["status"] === "number") return record["status"];
  if (typeof record["statusCode"] === "number") return record["statusCode"];
  if (typeof record["code"] === "number") return record["code"];
  return null;
}

function getErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === "object" && err !== null) {
    const msg = (err as Record<string, unknown>)["message"];
    if (typeof msg === "string") return msg;
  }
  return String(err);
}

/**
 * Returns true if the error is a transient Gemini capacity/rate-limit error
 * (`503 UNAVAILABLE` or `429 RESOURCE_EXHAUSTED`).
 */
export function isTransientGeminiError(err: unknown): boolean {
  const status = getErrorStatus(err);
  if (status === 503 || status === 429) return true;

  const msg = getErrorMessage(err).toUpperCase();
  return (
    msg.includes("503") ||
    msg.includes("429") ||
    msg.includes("UNAVAILABLE") ||
    msg.includes("RESOURCE_EXHAUSTED") ||
    msg.includes("OVERLOADED") ||
    msg.includes("RATE LIMIT")
  );
}

/**
 * Executes a Gemini API call with capped exponential backoff + jitter on 503/429.
 * On later attempts (`attempt > fallbackAfterAttempt`), passes `useFallbackModel = true`
 * so callers can fail over from `gemini-3.8-flash` to `gemini-3.5-flash-lite`.
 */
export async function withGeminiRetry<T>(
  fn: (attempt: number, useFallbackModel: boolean) => Promise<T>,
  opts?: GeminiRetryOptions,
): Promise<T> {
  const maxAttempts = opts?.maxAttempts ?? DEFAULT_INTERACTIVE_OPTS.maxAttempts;
  const baseDelayMs = opts?.baseDelayMs ?? DEFAULT_INTERACTIVE_OPTS.baseDelayMs;
  const maxDelayMs = opts?.maxDelayMs ?? DEFAULT_INTERACTIVE_OPTS.maxDelayMs;
  const jitterMs = opts?.jitterMs ?? DEFAULT_INTERACTIVE_OPTS.jitterMs;
  const fallbackAfterAttempt =
    opts?.fallbackAfterAttempt ?? DEFAULT_INTERACTIVE_OPTS.fallbackAfterAttempt;
  const sleep = opts?.sleep ?? defaultSleep;

  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const useFallbackModel = attempt > fallbackAfterAttempt;
    try {
      return await fn(attempt, useFallbackModel);
    } catch (err) {
      lastError = err;
      const isLast = attempt >= maxAttempts;
      if (!isTransientGeminiError(err) || isLast) {
        throw err;
      }

      const expDelay = Math.min(maxDelayMs, baseDelayMs * 2 ** (attempt - 1));
      const jitter = jitterMs > 0 ? Math.floor(Math.random() * jitterMs) : 0;
      const waitMs = expDelay + jitter;

      logger.warn("Gemini transient error — retrying", {
        attempt,
        maxAttempts,
        waitMs,
        useFallbackModelNext: attempt + 1 > fallbackAfterAttempt,
        status: getErrorStatus(err),
      });

      await sleep(waitMs);
    }
  }

  throw lastError instanceof Error ? lastError : new Error("Gemini execution failed after max retries.");
}
