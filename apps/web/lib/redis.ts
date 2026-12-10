import "server-only";
import { Redis } from "@upstash/redis";
import { createLogger } from "@servyn/observability";

const logger = createLogger({ service: "web", module: "redis" });

let _redis: Redis | null | undefined;

/** Shared Upstash client (null when not configured — callers degrade gracefully). */
export function getRedisClient(): Redis | null {
  if (_redis !== undefined) return _redis;
  const url = process.env["UPSTASH_REDIS_REST_URL"]?.trim();
  const token = process.env["UPSTASH_REDIS_REST_TOKEN"]?.trim();
  if (!url || !token) {
    logger.debug("Upstash not configured — Redis-backed features degrade to no-op");
    _redis = null;
    return null;
  }
  _redis = new Redis({ url, token });
  return _redis;
}
