"use client";

import * as React from "react";
import Link from "next/link";
import { z } from "zod/v4";
import { ArrowRight, RefreshCw, Sparkles } from "lucide-react";

const CoachRecommendationSchema = z.object({
  priority: z.enum(["high", "medium", "low"]),
  category: z.enum(["profile", "pricing", "listings", "trust"]),
  title: z.string(),
  action: z.string(),
  href: z.string(),
});

const CoachDataSchema = z.object({
  score: z.number(),
  headline: z.string(),
  summary: z.string(),
  recommendations: z.array(CoachRecommendationSchema),
  source: z.enum(["gemini", "rule_based_fallback"]),
  generatedAt: z.string(),
  cached: z.boolean(),
});

const CoachResponseSchema = z.object({
  ok: z.boolean(),
  data: CoachDataSchema.optional(),
  error: z.object({ message: z.string().optional() }).optional(),
});

interface CoachRecommendation {
  priority: "high" | "medium" | "low";
  category: "profile" | "pricing" | "listings" | "trust";
  title: string;
  action: string;
  href: string;
}

interface CoachData {
  score: number;
  headline: string;
  summary: string;
  recommendations: CoachRecommendation[];
  source: "gemini" | "rule_based_fallback";
  generatedAt: string;
  cached: boolean;
}

const PRIORITY_PILL: Record<CoachRecommendation["priority"], string> = {
  high: "bg-blush text-blush-d",
  medium: "bg-butter text-butter-d",
  low: "bg-sky text-sky-d",
};

export function VendorAiCoachCard({ role }: { role: "vendor" | "seller" }) {
  const [data, setData] = React.useState<CoachData | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [refreshing, setRefreshing] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/v1/vendor/ai/profile-coach?role=${role}`);
        const raw: unknown = await res.json();
        const parsed = CoachResponseSchema.safeParse(raw);
        if (!res.ok || !parsed.success || !parsed.data.ok || !parsed.data.data) {
          const msg = parsed.success ? parsed.data.error?.message : undefined;
          throw new Error(msg ?? "Could not load AI coach.");
        }
        if (!cancelled) setData(parsed.data.data);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Could not load AI coach.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [role]);

  async function handleRefresh() {
    setRefreshing(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/vendor/ai/profile-coach", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role }),
      });
      const raw: unknown = await res.json();
      const parsed = CoachResponseSchema.safeParse(raw);
      if (!res.ok || !parsed.success || !parsed.data.ok || !parsed.data.data) {
        const msg = parsed.success ? parsed.data.error?.message : undefined;
        throw new Error(msg ?? "Could not refresh AI coach.");
      }
      setData(parsed.data.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not refresh AI coach.");
    } finally {
      setRefreshing(false);
    }
  }

  return (
    <section
      aria-label="AI Pricing and Profile Coach"
      className="rounded-lg border border-line bg-surface p-5 shadow-soft"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-leaf-900 text-gold-300">
            <Sparkles className="size-4" aria-hidden="true" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-gold-600">
                {role === "seller" ? "Storefront & pricing coach" : "Profile & pricing coach"}
              </p>
              {data && (
                <span className="rounded-full bg-surface-2 px-2.5 py-0.5 text-[11px] font-medium text-mut">
                  {data.source === "gemini" ? "Gemini 3.5 Flash-Lite" : "Profile checklist rules"}
                </span>
              )}
            </div>
            {loading ? (
              <div className="mt-2 space-y-2">
                <div className="h-5 w-56 animate-pulse rounded-md bg-surface-2" />
                <div className="h-4 w-80 max-w-full animate-pulse rounded-md bg-surface-2" />
              </div>
            ) : data ? (
              <>
                <h2 className="mt-1 font-serif text-[1.15rem] font-semibold text-ink">
                  {data.headline}
                </h2>
                <p className="mt-1 text-[13px] text-ink-2">{data.summary}</p>
              </>
            ) : null}
          </div>
        </div>

        <div className="flex items-center gap-3">
          {data && (
            <div className="rounded-md border border-line bg-surface-2 px-3 py-1.5 text-center">
              <p className="text-[10px] font-bold uppercase tracking-wider text-mut">Readiness</p>
              <p className="font-serif text-[1.2rem] font-semibold leading-tight tabular-nums text-leaf-800">
                {data.score}%
              </p>
            </div>
          )}
          <button
            type="button"
            onClick={handleRefresh}
            disabled={loading || refreshing}
            className="inline-flex items-center gap-1.5 rounded-full border border-line-2 bg-surface-2 px-3.5 py-1.5 text-[12.5px] font-medium text-ink-2 transition-colors hover:bg-surface hover:text-ink disabled:opacity-50"
          >
            <RefreshCw className={`size-3.5 ${refreshing ? "animate-spin" : ""}`} aria-hidden />
            {refreshing ? "Refreshing…" : "Refresh tips"}
          </button>
        </div>
      </div>

      {error && (
        <p className="mt-3 rounded-md bg-blush px-3 py-2 text-[12.5px] text-blush-d" role="alert">
          {error}
        </p>
      )}

      {!loading && data && data.recommendations.length > 0 && (
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {data.recommendations.map((rec, idx) => (
            <div
              key={`${rec.category}-${idx}`}
              className="flex flex-col justify-between gap-2.5 rounded-md border border-line bg-surface-2 p-3.5"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10.5px] font-bold uppercase ${PRIORITY_PILL[rec.priority]}`}
                  >
                    {rec.priority}
                  </span>
                  <p className="text-[13.5px] font-semibold text-ink">{rec.title}</p>
                </div>
                <p className="mt-1 text-[12.5px] leading-[1.5] text-mut">{rec.action}</p>
              </div>
              <Link
                href={rec.href}
                className="inline-flex items-center gap-1 text-[12px] font-semibold text-leaf-700 hover:text-leaf-900"
              >
                Take action
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </Link>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
