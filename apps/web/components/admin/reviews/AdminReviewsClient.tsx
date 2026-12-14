"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Star, Sparkles } from "lucide-react";

interface ModerationTriage {
  riskLevel: "low" | "medium" | "high";
  recommendedAction: "approve" | "request_edits" | "hide_or_reject";
  flags: string[];
  explanation: string;
  draftReason: string;
}

const RISK_PILL: Record<ModerationTriage["riskLevel"], string> = {
  low: "bg-mint text-mint-d",
  medium: "bg-butter text-butter-d",
  high: "bg-blush text-blush-d",
};

export interface AdminReviewRow {
  id: string;
  rating: number;
  body: string | null;
  moderationState: "pending" | "published" | "hidden";
  createdAt: string;
  customerName: string;
  vendorName: string;
}

interface AdminReviewsClientProps {
  items: AdminReviewRow[];
  activeState: string;
}

const STATE_PILLS = [
  { value: "pending", label: "Pending" },
  { value: "published", label: "Published" },
  { value: "hidden", label: "Hidden" },
] as const;

const STATE_PILL_CLASSES: Record<string, string> = {
  pending: "bg-butter text-butter-d",
  published: "bg-mint text-mint-d",
  hidden: "bg-line text-mut",
};

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function AdminReviewsClient({ items, activeState }: AdminReviewsClientProps) {
  const router = useRouter();
  const [pending, setPending] = React.useState<string | null>(null);
  const [triageLoading, setTriageLoading] = React.useState<string | null>(null);
  const [triageMap, setTriageMap] = React.useState<Record<string, ModerationTriage>>({});
  const [copiedId, setCopiedId] = React.useState<string | null>(null);
  const [actionResult, setActionResult] = React.useState<{
    reviewId: string;
    ok: boolean;
    message: string;
  } | null>(null);

  async function runAiTriage(reviewId: string) {
    setTriageLoading(reviewId);
    setActionResult(null);
    try {
      const res = await fetch("/api/v1/admin/ai/moderation-triage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "review", id: reviewId }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        data?: ModerationTriage;
        error?: { message?: string };
      };
      if (!res.ok || !json.ok || !json.data) {
        setActionResult({
          reviewId,
          ok: false,
          message: json.error?.message ?? "AI triage failed.",
        });
        return;
      }
      const triageData = json.data;
      setTriageMap((prev) => ({ ...prev, [reviewId]: triageData }));
    } catch {
      setActionResult({ reviewId, ok: false, message: "AI triage request failed." });
    } finally {
      setTriageLoading(null);
    }
  }

  async function handleCopyDraftReason(reviewId: string, reason: string) {
    try {
      await navigator.clipboard.writeText(reason);
      setCopiedId(reviewId);
      setTimeout(() => setCopiedId((prev) => (prev === reviewId ? null : prev)), 2000);
    } catch {
      setActionResult({ reviewId, ok: false, message: "Could not copy to clipboard." });
    }
  }

  async function moderationAction(reviewId: string, state: "published" | "hidden") {
    setPending(reviewId);
    setActionResult(null);
    try {
      const res = await fetch(`/api/v1/admin/reviews/${encodeURIComponent(reviewId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ state }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
        setActionResult({
          reviewId,
          ok: false,
          message: data?.error?.message ?? "Action failed. Please try again.",
        });
        return;
      }
      setActionResult({
        reviewId,
        ok: true,
        message: state === "published" ? "Review published." : "Review hidden.",
      });
      router.refresh();
    } catch {
      setActionResult({ reviewId, ok: false, message: "Something went wrong." });
    } finally {
      setPending(null);
    }
  }

  function navigate(state: string) {
    const url = new URL(window.location.href);
    url.searchParams.set("state", state);
    router.push(url.pathname + url.search);
  }

  return (
    <div className="space-y-5">
      {/* State filter pills */}
      <div className="flex flex-wrap gap-2">
        {STATE_PILLS.map((p) => (
          <button
            key={p.value}
            type="button"
            onClick={() => navigate(p.value)}
            className={`rounded-full px-3 py-1 text-[13px] font-medium transition-colors ${
              activeState === p.value
                ? "bg-leaf-900 text-cream"
                : "border border-line-2 bg-surface-2 text-ink-2 hover:bg-surface"
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      {items.length === 0 ? (
        <div className="rounded-lg border border-line bg-surface py-10 text-center shadow-soft">
          <p className="text-[13.5px] text-mut">No {activeState} reviews.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((review) => (
            <div
              key={review.id}
              className="rounded-lg border border-line bg-surface p-5 shadow-soft"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[13.5px] font-semibold text-ink">
                      {review.customerName}
                    </span>
                    <span className="text-[12.5px] text-mut">→ {review.vendorName}</span>
                    <div className="flex items-center gap-0.5">
                      {[1, 2, 3, 4, 5].map((s) => (
                        <Star
                          key={s}
                          className={`size-3 ${s <= review.rating ? "fill-gold-500 text-gold-500" : "fill-none text-line"}`}
                          aria-hidden
                        />
                      ))}
                    </div>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11.5px] font-semibold ${STATE_PILL_CLASSES[review.moderationState] ?? ""}`}
                    >
                      {review.moderationState}
                    </span>
                    <span className="text-[12px] text-mut">{formatDate(review.createdAt)}</span>
                  </div>
                  {review.body && (
                    <p className="mt-1.5 text-[13px] text-ink-2 line-clamp-3">{review.body}</p>
                  )}

                  {/* Inline action feedback */}
                  {actionResult?.reviewId === review.id && (
                    <p
                      className={`mt-2 text-[12.5px] font-medium ${actionResult.ok ? "text-mint-d" : "text-blush-d"}`}
                      role="alert"
                    >
                      {actionResult.message}
                    </p>
                  )}

                  {triageMap[review.id] && (
                    <div className="mt-3 rounded-md border border-line bg-surface-2 p-3 text-[12.5px]">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-bold uppercase ${RISK_PILL[triageMap[review.id]!.riskLevel]}`}
                        >
                          {triageMap[review.id]!.riskLevel} risk
                        </span>
                        <span className="font-semibold text-ink">
                          Suggest: {triageMap[review.id]!.recommendedAction.replace(/_/g, " ")}
                        </span>
                        {triageMap[review.id]!.flags.map((f, idx) => (
                          <span
                            key={idx}
                            className="rounded-full bg-surface px-2 py-0.5 text-[11px] text-mut"
                          >
                            {f}
                          </span>
                        ))}
                      </div>
                      <p className="mt-1.5 text-ink-2">{triageMap[review.id]!.explanation}</p>
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2">
                        <span className="text-mut">
                          Draft reason: &ldquo;{triageMap[review.id]!.draftReason}&rdquo;
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            void handleCopyDraftReason(review.id, triageMap[review.id]!.draftReason)
                          }
                          className="shrink-0 rounded-full border border-line-2 bg-surface px-2.5 py-0.5 text-[11px] font-medium text-ink-2 hover:text-ink"
                        >
                          {copiedId === review.id ? "Copied" : "Copy reason"}
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Actions */}
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    disabled={triageLoading === review.id}
                    onClick={() => void runAiTriage(review.id)}
                    className="inline-flex items-center gap-1 rounded-full border border-line-2 bg-surface-2 px-3 py-1 text-[12.5px] font-medium text-ink-2 hover:bg-surface hover:text-ink disabled:opacity-50"
                  >
                    <Sparkles className="size-3.5 text-gold-600" aria-hidden />
                    {triageLoading === review.id ? "Triaging…" : "AI Triage"}
                  </button>
                  {review.moderationState !== "published" && (
                    <button
                      type="button"
                      disabled={pending === review.id}
                      onClick={() => void moderationAction(review.id, "published")}
                      className="rounded-full border border-line-2 bg-surface-2 px-3 py-1 text-[13px] font-medium text-ink hover:bg-leaf-50 hover:border-leaf-200 active:scale-[0.97] disabled:opacity-50"
                    >
                      Publish
                    </button>
                  )}
                  {review.moderationState !== "hidden" && (
                    <button
                      type="button"
                      disabled={pending === review.id}
                      onClick={() => void moderationAction(review.id, "hidden")}
                      className="rounded-full border border-line-2 bg-surface-2 px-3 py-1 text-[13px] font-medium text-mut hover:text-ink active:scale-[0.97] disabled:opacity-50"
                    >
                      Hide
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
