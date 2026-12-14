import "server-only";
import { Redis } from "@upstash/redis";
import { z } from "zod/v4";

const FeeConfigSchema = z.object({
  model: z.enum(["on_top", "taken_out"]).default("taken_out"),
  pctBps: z.coerce.number().int().min(0).max(10000).default(1000),
  sellerOnboardingMode: z
    .enum(["open", "invite_only", "approval_only"])
    .default("open"),
});

export type AppFeeConfig = z.infer<typeof FeeConfigSchema>;

const FEE_CONFIG_CACHE_KEY = "servyn:fee_config:singleton";
const FEE_CONFIG_TTL_SECONDS = 300; // 5 minutes (AD-32)

let _redis: Redis | null | undefined;

function getRedis(): Redis | null {
  if (_redis !== undefined) return _redis;
  const url = process.env["UPSTASH_REDIS_REST_URL"]?.trim();
  const token = process.env["UPSTASH_REDIS_REST_TOKEN"]?.trim();
  if (!url || !token) {
    _redis = null;
    return null;
  }
  _redis = new Redis({ url, token });
  return _redis;
}

/**
 * Environment-variable fallback fee configuration.
 */
export function getFeeConfig(): AppFeeConfig {
  const parsed = FeeConfigSchema.safeParse({
    model: process.env["SERVYN_FEE_MODEL"] || "taken_out",
    pctBps: process.env["SERVYN_FEE_PCT_BPS"] ?? 1000,
    sellerOnboardingMode: "open",
  });
  if (!parsed.success) {
    return { model: "taken_out", pctBps: 1000, sellerOnboardingMode: "open" };
  }
  return parsed.data;
}

/**
 * Read the fee config from the DB singleton (AD-32), cached in Upstash Redis
 * with a 5-minute TTL. Falls back to environment variables if DB/cache are unavailable.
 */
export async function getFeeConfigFromDb(adminRepo: {
  getFeeConfig: () => Promise<{
    model: "on_top" | "taken_out";
    pctBps: number;
    sellerOnboardingMode?: "open" | "invite_only" | "approval_only";
  } | null>;
}): Promise<AppFeeConfig> {
  const redis = getRedis();
  if (redis) {
    try {
      const cached = await redis.get<unknown>(FEE_CONFIG_CACHE_KEY);
      const parsed = FeeConfigSchema.safeParse(cached);
      if (parsed.success) return parsed.data;
    } catch {
      // Cache read failure — fall through to DB
    }
  }

  try {
    const dbConfig = await adminRepo.getFeeConfig();
    if (dbConfig) {
      const normalized = FeeConfigSchema.parse(dbConfig);
      if (redis) {
        await redis
          .set(FEE_CONFIG_CACHE_KEY, normalized, { ex: FEE_CONFIG_TTL_SECONDS })
          .catch(() => {});
      }
      return normalized;
    }
  } catch {
    // Fall through to env-var default
  }

  return getFeeConfig();
}

export async function invalidateFeeConfigCache(): Promise<void> {
  const redis = getRedis();
  if (!redis) return;
  try {
    await redis.del(FEE_CONFIG_CACHE_KEY);
  } catch {
    // Non-fatal
  }
}
