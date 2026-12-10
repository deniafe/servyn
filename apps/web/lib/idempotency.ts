import "server-only";
import { getRedisClient } from "@/lib/redis";
import { createLogger } from "@servyn/observability";

const logger = createLogger({ service: "web", module: "idempotency" });

const TTL_SECONDS = 86_400; // 24h

export interface IdempotencyClaim {
  /** True when this key is newly claimed by the caller. */
  readonly claimed: boolean;
  /** The value stored under the key from a previous call, if any. */
  readonly existing: string | null;
}

/**
 * Claim an idempotency key (SET NX EX). When Upstash is unavailable the
 * claim always succeeds with a warn — same best-effort posture as the
 * slot cache (spec 13.md §Logic 2.6).
 */
export async function claimIdempotencyKey(
  scope: string,
  key: string,
): Promise<IdempotencyClaim> {
  const redis = getRedisClient();
  if (!redis) {
    logger.warn("idempotency unavailable (no Redis); proceeding without dedupe", { scope });
    return { claimed: true, existing: null };
  }
  try {
    const existing = await redis.set(`idem:${scope}:${key}`, "pending", {
      nx: true,
      ex: TTL_SECONDS,
    });
    if (existing === "OK") return { claimed: true, existing: null };
    const prior = await redis.get<string>(`idem:${scope}:${key}`);
    return { claimed: false, existing: prior ?? null };
  } catch (err) {
    logger.warn("idempotency claim failed; proceeding without dedupe", {
      scope,
      error: err instanceof Error ? err.message : String(err),
    });
    return { claimed: true, existing: null };
  }
}

/** Store the resulting entity id under a previously claimed key. */
export async function storeIdempotencyResult(
  scope: string,
  key: string,
  value: string,
): Promise<void> {
  const redis = getRedisClient();
  if (!redis) return;
  try {
    await redis.set(`idem:${scope}:${key}`, value, { ex: TTL_SECONDS });
  } catch (err) {
    logger.warn("idempotency store failed", {
      scope,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

/** Read the stored result under a key (for replaying a prior response). */
export async function readIdempotencyResult(
  scope: string,
  key: string,
): Promise<string | null> {
  const redis = getRedisClient();
  if (!redis) return null;
  try {
    return (await redis.get<string>(`idem:${scope}:${key}`)) ?? null;
  } catch {
    return null;
  }
}

/** Release a pending idempotency claim when the operation fails before completion. */
export async function releaseIdempotencyKey(scope: string, key: string): Promise<void> {
  const redis = getRedisClient();
  if (!redis) return;
  try {
    await redis.del(`idem:${scope}:${key}`);
  } catch (err) {
    logger.warn("idempotency release failed", {
      scope,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}
