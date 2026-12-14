import "server-only";
import { createLogger } from "@servyn/observability";

const logger = createLogger({ service: "web", module: "ai.retry" });

export interface GeminiRetryOptions {
  /** Maximum attempts including initial call. Default: 3 (interactive). */
  maxAttempts?: number;
  /** Initial backoff delay in ms. Default: 250ms. */
  baseDelayMs?: number;
  /** Maximum delay cap per wait in ms. Default: 1000ms. */
  maxDelayMs?: number;
  /** Random jitter added per wait (0..jitterMs). Default: 100ms. */
  jitterMs?: number;
  /** Attempt number (1-indexed) after which `useFallbackModel` becomes true. Default: 1 (attempts 2+ use fallback). */
  fallbackAfterAttempt?: number;
  /** Total wall-clock budget in ms for interactive calls. Default: 6500ms. */
  maxTotalMs?: number;
  /** Optional sleep override for deterministic unit testing. */
  sleep?: (ms: number) => Promise<void>;
}

/**
 * Longer retry profile for background Inngest jobs where HTTP timeouts do not apply.
 */
export const BACKGROUND_RETRY_OPTS: Required<Omit<GeminiRetryOptions, "sleep" | "maxTotalMs">> = {
  maxAttempts: 12,
  baseDelayMs: 1000,
  maxDelayMs: 16000,
  jitterMs: 500,
  fallbackAfterAttempt: 6,
};

const DEFAULT_INTERACTIVE_OPTS: Required<Omit<GeminiRetryOptions, "sleep">> = {
  maxAttempts: 3,
  baseDelayMs: 250,
  maxDelayMs: 1000,
  jitterMs: 100,
  fallbackAfterAttempt: 1,
  maxTotalMs: 6500,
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
  if (status === 503 || status === 429 || status === 504) return true;

  const msg = getErrorMessage(err).toUpperCase();
  return (
    msg.includes("503") ||
    msg.includes("429") ||
    msg.includes("504") ||
    msg.includes("UNAVAILABLE") ||
    msg.includes("RESOURCE_EXHAUSTED") ||
    msg.includes("OVERLOADED") ||
    msg.includes("RATE LIMIT") ||
    msg.includes("TIMED OUT") ||
    msg.includes("TIMEOUT")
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
  const maxTotalMs = opts?.maxTotalMs ?? DEFAULT_INTERACTIVE_OPTS.maxTotalMs;
  const sleep = opts?.sleep ?? defaultSleep;
  const startedAt = Date.now();

  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    if (attempt > 1 && Date.now() - startedAt >= maxTotalMs) {
      break;
    }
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

      if (Date.now() - startedAt + waitMs >= maxTotalMs) {
        throw err;
      }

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
