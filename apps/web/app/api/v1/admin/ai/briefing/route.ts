import "server-only";
import { NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { createAdminRepository } from "@servyn/domain-admin";
import {
  ADMIN_HEALTH_BRIEFING_JSON_SCHEMA,
  ADMIN_HEALTH_BRIEFING_SYSTEM,
  AdminHealthBriefingSchema,
  adminHealthBriefingPrompt,
  getLlmProvider,
  type AdminBriefingAction,
  type AdminBriefingArea,
  type AdminBriefingInput,
  type AdminHealthBriefing,
} from "@servyn/ai";
import { hasAdminPermission, type AdminRole } from "@servyn/shared";
import { createLogger } from "@servyn/observability";
import { requireAdminApi } from "@/lib/admin-auth";
import { checkAndSetMemoryCooldown } from "@/lib/profile-coach-cooldown";
import { getRedisClient } from "@/lib/redis";

const logger = createLogger({ service: "web", module: "api.admin.ai.briefing" });

const BRIEFING_TTL_SECONDS = 600; // 10 minutes
const REFRESH_COOLDOWN_SECONDS = 60;

type BriefingResponsePayload = AdminHealthBriefing & {
  source: "gemini" | "rule_based_fallback";
  generatedAt: string;
  cached: boolean;
};

function getAllowedAreas(adminRoles: readonly AdminRole[]): AdminBriefingArea[] {
  const areas: AdminBriefingArea[] = [];
  if (hasAdminPermission(adminRoles, "admin.disputes.resolve")) areas.push("disputes");
  if (hasAdminPermission(adminRoles, "admin.support.read")) areas.push("support");
  if (hasAdminPermission(adminRoles, "admin.verifications.review")) areas.push("verification");
  if (hasAdminPermission(adminRoles, "admin.safety.manage")) areas.push("safety");
  if (hasAdminPermission(adminRoles, "admin.reviews.moderate")) areas.push("reviews");
  if (hasAdminPermission(adminRoles, "admin.payments.read")) areas.push("payments");
  if (hasAdminPermission(adminRoles, "admin.listings.moderate")) areas.push("listings");
  return areas;
}

function buildDeterministicBriefing(
  input: AdminBriefingInput,
): AdminHealthBriefing {
  const actions: AdminBriefingAction[] = [];
  const allowed = new Set(input.allowedAreas);

  if (allowed.has("safety") && (input.openSafeguarding ?? 0) > 0) {
    actions.push({
      severity: "high",
      title: `${input.openSafeguarding} open safeguarding report${input.openSafeguarding === 1 ? "" : "s"}`,
      whyItMatters: "Childcare and safety reports require immediate triage.",
      suggestedAction: "Review open reports in the Safety queue and log initial assessment.",
      href: "/admin/safety",
      area: "safety",
    });
  }

  if (allowed.has("disputes") && (input.openDisputes ?? 0) > 0) {
    const oldest = input.oldestOpenDisputeHours;
    actions.push({
      severity: oldest !== null && oldest !== undefined && oldest >= 48 ? "high" : "medium",
      title: `${input.openDisputes} open dispute${input.openDisputes === 1 ? "" : "s"}`,
      whyItMatters:
        oldest !== null && oldest !== undefined
          ? `Oldest open dispute has been waiting ${oldest}h.`
          : "Protected payments remain held until disputes are resolved.",
      suggestedAction: "Open the disputes queue and use AI case summary to speed up resolution.",
      href: "/admin/disputes",
      area: "disputes",
    });
  }

  if (allowed.has("verification") && (input.pendingVerifications ?? 0) > 0) {
    actions.push({
      severity: (input.pendingVerifications ?? 0) >= 5 ? "high" : "medium",
      title: `${input.pendingVerifications} pending verification${input.pendingVerifications === 1 ? "" : "s"}`,
      whyItMatters: "Vendors cannot publish verified badges while documents sit in review.",
      suggestedAction: "Inspect submitted ID/insurance documents in Verification.",
      href: "/admin/verification",
      area: "verification",
    });
  }

  if (allowed.has("support") && (input.openSupportTickets ?? 0) > 0) {
    actions.push({
      severity: (input.openSupportTickets ?? 0) >= 10 ? "high" : "medium",
      title: `${input.openSupportTickets} open support ticket${input.openSupportTickets === 1 ? "" : "s"}`,
      whyItMatters: "Unanswered enquiries increase cancellation and dispute risk.",
      suggestedAction: "Open Support and use AI reply drafts to clear the queue.",
      href: "/admin/support",
      area: "support",
    });
  }

  if (allowed.has("reviews") && (input.pendingReviews ?? 0) > 0) {
    actions.push({
      severity: "low",
      title: `${input.pendingReviews} pending review${input.pendingReviews === 1 ? "" : "s"}`,
      whyItMatters: "Customers and vendors wait for moderation before reviews publish.",
      suggestedAction: "Run AI triage on pending reviews in Moderation.",
      href: "/admin/reviews",
      area: "reviews",
    });
  }

  const hasHigh = actions.some((a) => a.severity === "high");
  const status: AdminHealthBriefing["status"] = hasHigh
    ? "critical"
    : actions.length > 0
      ? "needs_attention"
      : "healthy";

  const headline =
    status === "healthy"
      ? "All monitored queues are clear"
      : `${actions.length} operational area${actions.length === 1 ? "" : "s"} need attention`;

  const summary =
    status === "healthy"
      ? "No open disputes, safeguarding reports, or overdue support/verification queues in your role scope."
      : "Prioritized runtime summary based on live queue counts and SLA thresholds.";

  return { status, headline, summary, actions: actions.slice(0, 6) };
}

async function buildAndCacheBriefing(
  adminRoles: readonly AdminRole[],
  cacheKey: string,
  forceRefresh: boolean,
): Promise<BriefingResponsePayload> {
  const redis = getRedisClient();

  if (!forceRefresh && redis) {
    try {
      const cached = await redis.get<BriefingResponsePayload>(cacheKey);
      if (cached) {
        return { ...cached, cached: true };
      }
    } catch (err) {
      logger.warn("Failed to read briefing cache", {
        err: err instanceof Error ? err.message : String(err),
      });
    }
  }

  const allowedAreas = getAllowedAreas(adminRoles);
  const repo = createAdminRepository(getDb());
  const [counts, charts] = await Promise.all([
    repo.getAdminKpiCounts(),
    repo.getAdminDashboardChartsData(30),
  ]);

  const allowedSet = new Set(allowedAreas);
  const input: AdminBriefingInput = {
    allowedAreas,
    ...(allowedSet.has("disputes")
      ? {
          openDisputes: counts.openDisputes,
          oldestOpenDisputeHours: counts.oldestOpenDisputeHours,
        }
      : {}),
    ...(allowedSet.has("verification")
      ? { pendingVerifications: counts.pendingVerifications }
      : {}),
    ...(allowedSet.has("safety") ? { openSafeguarding: counts.openSafeguarding } : {}),
    ...(allowedSet.has("reviews") ? { pendingReviews: counts.pendingReviews } : {}),
    ...(allowedSet.has("support") ? { openSupportTickets: counts.openSupportTickets } : {}),
    ...(allowedSet.has("payments")
      ? {
          paymentsHeldMinor: counts.paymentsHeldMinor,
          paymentsReleasedTodayMinor: counts.paymentsReleasedTodayMinor,
        }
      : {}),
    slaBreaches: charts.queueBacklog.filter((q) => {
      if (q.queue === "Disputes") return allowedSet.has("disputes");
      if (q.queue === "Support") return allowedSet.has("support");
      if (q.queue === "Verification") return allowedSet.has("verification");
      if (q.queue === "Safety") return allowedSet.has("safety");
      if (q.queue === "Reviews") return allowedSet.has("reviews");
      return false;
    }),
  };

  let briefing: AdminHealthBriefing;
  let source: "gemini" | "rule_based_fallback" = "rule_based_fallback";

  if (allowedAreas.length === 0) {
    briefing = {
      status: "healthy",
      headline: "No operational queues assigned to your role",
      summary: "Your current admin role does not include queue moderation permissions.",
      actions: [],
    };
  } else {
    try {
      const llm = getLlmProvider();
      const result = await llm.generateObject({
        system: ADMIN_HEALTH_BRIEFING_SYSTEM,
        prompt: adminHealthBriefingPrompt(input),
        schema: AdminHealthBriefingSchema,
        jsonSchema: ADMIN_HEALTH_BRIEFING_JSON_SCHEMA,
        maxTokens: 900,
      });
      // Enforce RBAC filtering on AI-returned actions as defense in depth
      briefing = {
        ...result.object,
        actions: result.object.actions.filter((a) => allowedSet.has(a.area)),
      };
      source = "gemini";
    } catch (err) {
      logger.warn("Gemini briefing unavailable — returning rule-based fallback", {
        err: err instanceof Error ? err.message : String(err),
      });
      briefing = buildDeterministicBriefing(input);
    }
  }

  const payload: BriefingResponsePayload = {
    ...briefing,
    source,
    generatedAt: new Date().toISOString(),
    cached: false,
  };

  if (redis) {
    try {
      await redis.set(cacheKey, payload, { ex: BRIEFING_TTL_SECONDS });
    } catch (err) {
      logger.warn("Failed to cache briefing", {
        err: err instanceof Error ? err.message : String(err),
      });
    }
  }

  return payload;
}

export async function GET(): Promise<NextResponse> {
  const gate = await requireAdminApi("admin.dashboard.read");
  if (!gate.ok) return gate.response;

  try {
    const roles = gate.session.identity.user.adminRoles ?? [];
    const roleKey = [...roles].sort().join(",") || "none";
    const cacheKey = `sv:admin:ai:briefing:${roleKey}`;
    const data = await buildAndCacheBriefing(roles, cacheKey, false);
    return NextResponse.json({ ok: true, data });
  } catch (err) {
    logger.error("GET /api/v1/admin/ai/briefing failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Failed to generate briefing" } },
      { status: 500 },
    );
  }
}

export async function POST(): Promise<NextResponse> {
  const gate = await requireAdminApi("admin.dashboard.read");
  if (!gate.ok) return gate.response;

  try {
    const roles = gate.session.identity.user.adminRoles ?? [];
    const roleKey = [...roles].sort().join(",") || "none";
    const cacheKey = `sv:admin:ai:briefing:${roleKey}`;
    const cooldownKey = `sv:admin:ai:briefing:cooldown:${gate.session.identity.user.id}`;

    const redis = getRedisClient();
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
                message: "Please wait 60 seconds before refreshing the AI briefing again.",
              },
            },
            { status: 429, headers: { "Retry-After": String(REFRESH_COOLDOWN_SECONDS) } },
          );
        }
        await redis.set(cooldownKey, "1", { ex: REFRESH_COOLDOWN_SECONDS });
        cooldownChecked = true;
      } catch (err) {
        logger.warn("Briefing Redis cooldown check failed — falling back to memory", {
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
              message: "Please wait 60 seconds before refreshing the AI briefing again.",
            },
          },
          { status: 429, headers: { "Retry-After": String(retryAfter) } },
        );
      }
    }

    const data = await buildAndCacheBriefing(roles, cacheKey, true);
    return NextResponse.json({ ok: true, data });
  } catch (err) {
    logger.error("POST /api/v1/admin/ai/briefing failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Failed to refresh briefing" } },
      { status: 500 },
    );
  }
}
