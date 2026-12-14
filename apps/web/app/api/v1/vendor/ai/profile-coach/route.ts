import "server-only";
import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod/v4";
import { asUserId } from "@servyn/core";
import { getDb } from "@servyn/db";
import { createCatalogRepository, createProductRepository } from "@servyn/domain-catalog";
import { createIdentityRepository, type VendorProfile } from "@servyn/domain-identity";
import {
  VENDOR_PROFILE_COACH_JSON_SCHEMA,
  VENDOR_PROFILE_COACH_SYSTEM,
  VendorProfileCoachSchema,
  getLlmProvider,
  vendorProfileCoachPrompt,
  type VendorCoachRecommendation,
  type VendorProfileCoach,
  type VendorProfileCoachInput,
} from "@servyn/ai";
import { createLogger } from "@servyn/observability";
import { getCurrentIdentity } from "@/lib/auth";
import { checkAndSetMemoryCooldown } from "@/lib/profile-coach-cooldown";
import { getRedisClient } from "@/lib/redis";

const logger = createLogger({ service: "web", module: "api.vendor.ai.profile-coach" });

const COACH_TTL_SECONDS = 1800; // 30 minutes
const REFRESH_COOLDOWN_SECONDS = 60;

const PostBodySchema = z.object({
  role: z.enum(["vendor", "seller"]).optional(),
});

type CoachPayload = VendorProfileCoach & {
  source: "gemini" | "rule_based_fallback";
  generatedAt: string;
  cached: boolean;
};

function buildDeterministicCoach(input: VendorProfileCoachInput): VendorProfileCoach {
  const recommendations: VendorCoachRecommendation[] = [];
  let score = 30;

  if (input.hasDescription) score += 15;
  else {
    recommendations.push({
      priority: "high",
      category: "profile",
      title: "Add a clear business bio",
      action: "Tell customers about your experience, specialities, and what makes your service or products stand out.",
      href: input.role === "seller" ? "/seller/storefront" : "/vendor/profile",
    });
  }

  if (input.hasProfileImage) score += 15;
  else {
    recommendations.push({
      priority: "medium",
      category: "profile",
      title: "Upload a profile photo or banner",
      action: "Listings with high-quality branding convert noticeably better in search.",
      href: input.role === "seller" ? "/seller/storefront" : "/vendor/profile",
    });
  }

  if (input.hasStripeConnect) score += 20;
  else {
    recommendations.push({
      priority: "high",
      category: "trust",
      title: "Connect Stripe payouts",
      action: "Complete Stripe Connect onboarding so you can accept bookings and receive protected payments.",
      href: "/vendor/connect",
    });
  }

  if (input.verificationStatus === "verified") score += 10;
  else {
    recommendations.push({
      priority: "medium",
      category: "trust",
      title: "Submit verification documents",
      action: "Verified providers earn a trust badge and rank higher in Servyn discovery.",
      href: "/vendor/verification",
    });
  }

  if (input.activeListingsCount > 0) score += 10;
  else {
    recommendations.push({
      priority: "high",
      category: "listings",
      title: input.role === "seller" ? "Publish your first product" : "Publish your first service",
      action:
        input.role === "seller"
          ? "Add an active product with clear UK pricing and stock."
          : "Publish at least one service with clear duration and pricing.",
      href: input.role === "seller" ? "/seller/products/new" : "/vendor/services/new",
    });
  }

  const clampedScore = Math.min(100, score);
  const headline =
    clampedScore >= 85
      ? "Strong profile readiness — keep listings fresh"
      : clampedScore >= 60
        ? "Good progress — a few steps will boost conversions"
        : "Complete key setup steps to start winning orders";

  const summary =
    recommendations.length === 0
      ? "Your profile, verification, payouts, and active listings are all in great shape."
      : `Focusing on ${recommendations[0]?.title.toLowerCase()} will have the biggest immediate impact.`;

  return {
    score: clampedScore,
    headline,
    summary,
    recommendations: recommendations.slice(0, 5),
  };
}

async function generateCoachPayload(
  userId: string,
  vendor: VendorProfile,
  role: "vendor" | "seller",
  forceRefresh: boolean,
): Promise<CoachPayload> {
  const redis = getRedisClient();
  const cacheKey = `sv:ai:coach:${userId}:${role}`;

  if (!forceRefresh && redis) {
    try {
      const cached = await redis.get<CoachPayload>(cacheKey);
      if (cached) return { ...cached, cached: true };
    } catch (err) {
      logger.warn("Failed to read profile coach cache", {
        err: err instanceof Error ? err.message : String(err),
      });
    }
  }

  const db = getDb();
  const identityRepo = createIdentityRepository(db);

  const [stats, hasProfileImage] = await Promise.all([
    role === "seller"
      ? createProductRepository(db).getSellerProductListingStats(asUserId(userId))
      : createCatalogRepository(db).getVendorServiceListingStats(vendor.id),
    identityRepo.hasVendorProfileMedia(vendor.id, role),
  ]);

  const input: VendorProfileCoachInput = {
    role,
    businessName: vendor.businessName ?? null,
    hasDescription: Boolean(vendor.description && vendor.description.trim().length > 10),
    hasProfileImage,
    verificationStatus: vendor.verificationStatus ?? "unverified",
    hasStripeConnect: Boolean(vendor.stripeAccountId),
    activeListingsCount: stats.activeCount,
    draftListingsCount: stats.draftCount,
    minPriceMinor: stats.minPriceMinor,
    maxPriceMinor: stats.maxPriceMinor,
    avgPriceMinor: stats.avgPriceMinor,
  };

  let coach: VendorProfileCoach;
  let source: "gemini" | "rule_based_fallback" = "rule_based_fallback";

  try {
    const llm = getLlmProvider();
    const res = await llm.generateObject({
      system: VENDOR_PROFILE_COACH_SYSTEM,
      prompt: vendorProfileCoachPrompt(input),
      schema: VendorProfileCoachSchema,
      jsonSchema: VENDOR_PROFILE_COACH_JSON_SCHEMA,
      maxTokens: 800,
    });
    coach = res.object;
    source = "gemini";
  } catch (err) {
    logger.warn("Gemini profile coach unavailable — returning rule-based fallback", {
      err: err instanceof Error ? err.message : String(err),
    });
    coach = buildDeterministicCoach(input);
  }

  const payload: CoachPayload = {
    ...coach,
    source,
    generatedAt: new Date().toISOString(),
    cached: false,
  };

  if (redis) {
    try {
      await redis.set(cacheKey, payload, { ex: COACH_TTL_SECONDS });
    } catch (err) {
      logger.warn("Failed to cache profile coach", {
        err: err instanceof Error ? err.message : String(err),
      });
    }
  }

  return payload;
}

export async function GET(req: NextRequest): Promise<NextResponse> {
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
  const roleParam = req.nextUrl.searchParams.get("role");
  const role: "vendor" | "seller" = roleParam === "seller" ? "seller" : "vendor";

  if (!vendor || (role === "seller" && !vendor.isSeller)) {
    return NextResponse.json(
      { ok: false, error: { code: "FORBIDDEN", message: `Active ${role} profile required.` } },
      { status: 403 },
    );
  }

  try {
    const data = await generateCoachPayload(
      session.identity.user.id as string,
      vendor,
      role,
      false,
    );
    return NextResponse.json({ ok: true, data });
  } catch (err) {
    logger.error("GET /api/v1/vendor/ai/profile-coach failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Failed to load profile coach." } },
      { status: 500 },
    );
  }
}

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
  const rawBody: unknown = await req.json().catch(() => ({}));
  const parsedBody = PostBodySchema.safeParse(rawBody);
  const role: "vendor" | "seller" =
    parsedBody.success && parsedBody.data.role === "seller" ? "seller" : "vendor";

  if (!vendor || (role === "seller" && !vendor.isSeller)) {
    return NextResponse.json(
      { ok: false, error: { code: "FORBIDDEN", message: `Active ${role} profile required.` } },
      { status: 403 },
    );
  }

  const redis = getRedisClient();
  const cooldownKey = `sv:ai:coach:cooldown:${session.identity.user.id}:${role}`;
  let cooldownChecked = false;
  if (redis) {
    try {
      const onCooldown = await redis.get<string>(cooldownKey);
      if (onCooldown) {
        return NextResponse.json(
          {
            ok: false,
            error: {
              code: "RATE_LIMITED",
              message: "Please wait 60 seconds before refreshing your coach tips.",
            },
          },
          { status: 429, headers: { "Retry-After": String(REFRESH_COOLDOWN_SECONDS) } },
        );
      }
      await redis.set(cooldownKey, "1", { ex: REFRESH_COOLDOWN_SECONDS });
      cooldownChecked = true;
    } catch (err) {
      logger.warn("Profile coach Redis cooldown check failed — falling back to memory", {
        err: err instanceof Error ? err.message : String(err),
      });
    }
  }

  if (!cooldownChecked) {
    const retryAfter = checkAndSetMemoryCooldown(cooldownKey, REFRESH_COOLDOWN_SECONDS);
    if (retryAfter !== null) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "RATE_LIMITED",
            message: "Please wait 60 seconds before refreshing your coach tips.",
          },
        },
        { status: 429, headers: { "Retry-After": String(retryAfter) } },
      );
    }
  }

  try {
    const data = await generateCoachPayload(
      session.identity.user.id as string,
      vendor,
      role,
      true,
    );
    return NextResponse.json({ ok: true, data });
  } catch (err) {
    logger.error("POST /api/v1/vendor/ai/profile-coach failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Failed to refresh profile coach." } },
      { status: 500 },
    );
  }
}
