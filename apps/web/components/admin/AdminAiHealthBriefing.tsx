"use client";

import * as React from "react";
import Link from "next/link";
import { z } from "zod/v4";
import { RefreshCw, Sparkles, ArrowRight } from "lucide-react";
import { extractApiError } from "@/components/admin/admin-fetch";

const BriefingActionSchema = z.object({
  severity: z.enum(["high", "medium", "low"]),
  title: z.string(),
  whyItMatters: z.string(),
  suggestedAction: z.string(),
  href: z.string(),
  area: z.string(),
});

const BriefingDataSchema = z.object({
  status: z.enum(["healthy", "needs_attention", "critical"]),
  headline: z.string(),
  summary: z.string(),
  actions: z.array(BriefingActionSchema),
  source: z.enum(["gemini", "rule_based_fallback"]),
  generatedAt: z.string(),
  cached: z.boolean(),
});

const BriefingResponseSchema = z.object({
  ok: z.boolean(),
  data: BriefingDataSchema.optional(),
  error: z.object({ message: z.string().optional() }).optional(),
});

interface BriefingAction {
  severity: "high" | "medium" | "low";
  title: string;
  whyItMatters: string;
  suggestedAction: string;
  href: string;
  area: string;
}

interface BriefingData {
  status: "healthy" | "needs_attention" | "critical";
  headline: string;
  summary: string;
  actions: BriefingAction[];
  source: "gemini" | "rule_based_fallback";
  generatedAt: string;
  cached: boolean;
}

const STATUS_META: Record<BriefingData["status"], { label: string; pillCls: string }> = {
  healthy: { label: "Healthy", pillCls: "bg-mint text-mint-d" },
  needs_attention: { label: "Needs attention", pillCls: "bg-butter text-butter-d" },
  critical: { label: "Critical", pillCls: "bg-blush text-blush-d" },
};

const SEVERITY_PILL: Record<BriefingAction["severity"], string> = {
  high: "bg-blush text-blush-d",
  medium: "bg-butter text-butter-d",
  low: "bg-sky text-sky-d",
};

export function AdminAiHealthBriefing() {
  const [data, setData] = React.useState<BriefingData | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [refreshing, setRefreshing] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch("/api/v1/admin/ai/briefing");
        const raw: unknown = await res.json();
        const parsed = BriefingResponseSchema.safeParse(raw);
        if (!res.ok || !parsed.success || !parsed.data.ok || !parsed.data.data) {
          throw new Error(extractApiError(raw, "Could not load operations briefing."));
        }
        if (!cancelled) setData(parsed.data.data);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Could not load briefing.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleRefresh() {
    setRefreshing(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/admin/ai/briefing", { method: "POST" });
      const raw: unknown = await res.json();
      const parsed = BriefingResponseSchema.safeParse(raw);
      if (!res.ok || !parsed.success || !parsed.data.ok || !parsed.data.data) {
        throw new Error(extractApiError(raw, "Could not refresh briefing."));
      }
      setData(parsed.data.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not refresh briefing.");
    } finally {
      setRefreshing(false);
    }
  }

  return (
    <section
      aria-label="AI Platform Health Briefing"
      className="mb-7 rounded-lg border border-line bg-surface p-6 shadow-soft"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-leaf-900 text-gold-300">
            <Sparkles className="size-4" aria-hidden />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-gold-600">
                Runtime AI briefing
              </p>
              {data && (
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${STATUS_META[data.status].pillCls}`}
                >
                  {STATUS_META[data.status].label}
                </span>
              )}
              {data && (
                <span className="rounded-full bg-surface-2 px-2.5 py-0.5 text-[11px] font-medium text-mut">
                  {data.source === "gemini" ? "Gemini 3.5 Flash-Lite" : "Live queue rules"}
                  {data.cached ? " · cached" : ""}
                </span>
              )}
            </div>
            {loading ? (
              <div className="mt-2 space-y-2">
                <div className="h-5 w-64 animate-pulse rounded-md bg-surface-2" />
                <div className="h-4 w-96 max-w-full animate-pulse rounded-md bg-surface-2" />
              </div>
            ) : data ? (
              <>
                <h2 className="mt-1 font-serif text-[1.25rem] font-semibold leading-snug text-ink">
                  {data.headline}
                </h2>
                <p className="mt-1 text-[13.5px] leading-[1.55] text-ink-2">{data.summary}</p>
              </>
            ) : null}
          </div>
        </div>

        <button
          type="button"
          onClick={handleRefresh}
          disabled={loading || refreshing}
          className="inline-flex items-center gap-1.5 rounded-full border border-line-2 bg-surface-2 px-3.5 py-1.5 text-[12.5px] font-medium text-ink-2 transition-colors hover:bg-surface hover:text-ink disabled:opacity-50"
        >
          <RefreshCw className={`size-3.5 ${refreshing ? "animate-spin" : ""}`} aria-hidden />
          {refreshing ? "Refreshing…" : "Refresh briefing"}
        </button>
      </div>

      {error && (
        <p className="mt-3 rounded-md bg-blush px-3 py-2 text-[12.5px] text-blush-d" role="alert">
          {error}
        </p>
      )}

      {!loading && data && data.actions.length > 0 && (
        <div className="mt-5 grid gap-3 md:grid-cols-2">
          {data.actions.map((action, idx) => (
            <div
              key={`${action.area}-${idx}`}
              className="flex flex-col justify-between gap-3 rounded-md border border-line bg-surface-2 p-4"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10.5px] font-bold uppercase tracking-[0.06em] ${SEVERITY_PILL[action.severity]}`}
                  >
                    {action.severity}
                  </span>
                  <h3 className="text-[14px] font-semibold text-ink">{action.title}</h3>
                </div>
                <p className="mt-1.5 text-[12.5px] leading-[1.5] text-mut">{action.whyItMatters}</p>
                <p className="mt-1.5 text-[12.5px] font-medium text-ink-2">
                  Next: {action.suggestedAction}
                </p>
              </div>
              <div>
                <Link
                  href={action.href}
                  className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-leaf-700 hover:text-leaf-900"
                >
                  Open queue
                  <ArrowRight className="size-3.5" aria-hidden />
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
