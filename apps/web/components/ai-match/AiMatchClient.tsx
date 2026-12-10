"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useUser } from "@clerk/nextjs";
import {
  ArrowRight,
  MapPin,
  Search,
  Sparkles,
  Star,
} from "lucide-react";
import {
  AiMatchResponseSchema,
  ServiceSearchResponseSchema,
  type AiMatchResultDto,
} from "@servyn/shared";
import { TurnstileWidget } from "@/components/observability/TurnstileWidget";
import { AiConsentDialog } from "./AiConsentDialog";
import { ClassicSearchPrompt } from "./ClassicSearchPrompt";
import { MatchFeedbackDialog } from "./MatchFeedbackDialog";
import { WhatSentPopover } from "./WhatSentPopover";
import { WhyRankedPopover } from "./WhyRankedPopover";

const EXAMPLE_PROMPTS = [
  "Knotless braids under £80 in Hulme, Saturday morning",
  "Fade and beard trim under £30 in Salford",
  "Jollof & small chops catering for 40 guests",
  "Makeup artist for birthday party in Moss Side",
] as const;

const AI_CONSENT_KEY = "sv_ai_consent";
const AI_OPT_OUT_KEY = "sv_ai_opt_out";

function formatPenceGBP(pence: number): string {
  return `£${(pence / 100).toFixed(2)}`;
}

export function AiMatchClient() {
  const router = useRouter();
  const { isLoaded, isSignedIn } = useUser();

  const [query, setQuery] = React.useState("");
  const [submittedQuery, setSubmittedQuery] = React.useState("");
  const [turnstileToken, setTurnstileToken] = React.useState<string | null>(null);

  const [consentOpen, setConsentOpen] = React.useState(false);
  const [hasConsent, setHasConsent] = React.useState(false);
  const [optedOut, setOptedOut] = React.useState(false);

  const [isPending, setIsPending] = React.useState(false);
  const [results, setResults] = React.useState<AiMatchResultDto[]>([]);
  const [matchSource, setMatchSource] = React.useState<"ai" | "classic">("ai");
  const [fallbackNotice, setFallbackNotice] = React.useState<string | null>(null);

  const abortControllerRef = React.useRef<AbortController | null>(null);
  const requestIdRef = React.useRef(0);

  React.useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  React.useEffect(() => {
    if (!isLoaded) return;
    let active = true;

    async function syncConsentState() {
      const sessionOptOut =
        typeof window !== "undefined" && window.sessionStorage.getItem(AI_OPT_OUT_KEY) === "1";
      if (sessionOptOut) {
        if (!active) return;
        setOptedOut(true);
        setConsentOpen(false);
        return;
      }

      const localConsent =
        typeof window !== "undefined" && window.localStorage.getItem(AI_CONSENT_KEY) === "1";

      if (isSignedIn) {
        try {
          const res = await fetch("/api/v1/me/consent");
          const raw: unknown = res.ok ? await res.json() : null;
          if (!active) return;
          const dbConsent =
            typeof raw === "object" &&
            raw !== null &&
            "consent" in raw &&
            typeof (raw as { consent?: { ai_match?: unknown } }).consent?.ai_match === "boolean"
              ? (raw as { consent: { ai_match: boolean } }).consent.ai_match
              : false;
          const granted = dbConsent || localConsent;
          setHasConsent(granted);
          setConsentOpen(!granted);
        } catch {
          if (!active) return;
          setHasConsent(localConsent);
          setConsentOpen(!localConsent);
        }
      } else {
        await Promise.resolve();
        if (!active) return;
        setHasConsent(localConsent);
        setConsentOpen(!localConsent);
      }
    }

    void syncConsentState();

    return () => {
      active = false;
    };
  }, [isLoaded, isSignedIn]);

  async function handleAcceptAiMatch() {
    if (isSignedIn) {
      const res = await fetch("/api/v1/me/consent", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ai_match: true }),
      });
      if (!res.ok) {
        throw new Error(`Failed to persist consent (${res.status})`);
      }
    }
    if (typeof window !== "undefined") {
      window.localStorage.setItem(AI_CONSENT_KEY, "1");
      window.sessionStorage.removeItem(AI_OPT_OUT_KEY);
    }
    setHasConsent(true);
    setOptedOut(false);
    setConsentOpen(false);
  }

  function handleUseClassicSearch() {
    if (typeof window !== "undefined") {
      window.sessionStorage.setItem(AI_OPT_OUT_KEY, "1");
    }
    setOptedOut(true);
    setConsentOpen(false);
    const dest = query.trim()
      ? `/search?q=${encodeURIComponent(query.trim())}`
      : "/search";
    router.push(dest);
  }

  function handleSessionOptOut() {
    if (typeof window !== "undefined") {
      window.sessionStorage.setItem(AI_OPT_OUT_KEY, "1");
    }
    setOptedOut(true);
  }

  function handleReenableAi() {
    if (typeof window !== "undefined") {
      window.sessionStorage.removeItem(AI_OPT_OUT_KEY);
    }
    setOptedOut(false);
    if (!hasConsent) {
      setConsentOpen(true);
    }
  }

  async function runMatch(searchQuery: string) {
    const trimmed = searchQuery.trim();
    if (!trimmed) return;

    if (!turnstileToken) {
      setFallbackNotice("Please complete bot verification before searching.");
      return;
    }

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;
    const reqId = ++requestIdRef.current;

    setSubmittedQuery(trimmed);
    setIsPending(true);
    setFallbackNotice(null);

    try {
      const res = await fetch("/api/v1/ai-match", {
        method: "POST",
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          "x-sv-ai-consent": hasConsent ? "1" : "0",
        },
        body: JSON.stringify({
          q: trimmed,
          turnstileToken,
        }),
      });

      if (!res.ok) {
        throw new Error(`AI Match HTTP ${res.status}`);
      }

      const raw: unknown = await res.json();
      const parsed = AiMatchResponseSchema.safeParse(raw);
      if (!parsed.success) {
        throw new Error("Invalid AI Match response shape");
      }

      if (controller.signal.aborted || reqId !== requestIdRef.current) return;
      setResults(parsed.data.results);
      setMatchSource(parsed.data.matchSource);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      if (controller.signal.aborted || reqId !== requestIdRef.current) return;

      // Classic search fallback when /api/v1/ai-match fails
      try {
        const fallbackRes = await fetch(
          `/api/v1/services/search?q=${encodeURIComponent(trimmed)}&limit=6`,
          { signal: controller.signal },
        );
        if (fallbackRes.ok) {
          const fallbackRaw: unknown = await fallbackRes.json();
          const parsedClassic = ServiceSearchResponseSchema.safeParse(fallbackRaw);
          if (parsedClassic.success) {
            if (controller.signal.aborted || reqId !== requestIdRef.current) return;
            const mapped: AiMatchResultDto[] = parsedClassic.data.results.map((r, idx) => ({
              ...r,
              rank: idx + 1,
              score: Math.max(50, 90 - idx * 6),
              reason: "",
              matchSource: "classic",
            }));
            setResults(mapped);
            setMatchSource("classic");
            setFallbackNotice(
              "AI Match is temporarily unavailable — showing search results instead.",
            );
            return;
          }
        }
      } catch (fallbackErr) {
        if (fallbackErr instanceof DOMException && fallbackErr.name === "AbortError") return;
      }

      if (controller.signal.aborted || reqId !== requestIdRef.current) return;
      setResults([]);
      setMatchSource("classic");
      setFallbackNotice(
        "AI Match is temporarily unavailable — please try classic search.",
      );
    } finally {
      if (reqId === requestIdRef.current) {
        setIsPending(false);
      }
    }
  }

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    if (!query.trim()) return;
    if (optedOut) {
      router.push(`/search?q=${encodeURIComponent(query.trim())}`);
      return;
    }
    void runMatch(query);
  }

  function handlePromptClick(prompt: string) {
    setQuery(prompt);
    if (optedOut) {
      router.push(`/search?q=${encodeURIComponent(prompt)}`);
      return;
    }
    void runMatch(prompt);
  }

  return (
    <div className="bg-cream text-ink">
      <AiConsentDialog
        open={consentOpen}
        onOpenChange={setConsentOpen}
        onAcceptAiMatch={handleAcceptAiMatch}
        onUseClassicSearch={handleUseClassicSearch}
      />

      {/* Leaf-900 Hero */}
      <section className="bg-leaf-900 px-6 py-14 text-cream lg:px-8">
        <div className="mx-auto max-w-[760px] text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-gold-400/35 bg-gold-400/15 px-3.5 py-1 text-[11px] font-bold uppercase tracking-[0.08em] text-gold-300">
            <Sparkles className="size-3.5" aria-hidden="true" />
            <span>AI-Powered Matching</span>
          </span>
          <h1 className="mt-4 font-serif text-3xl font-medium sm:text-4xl">
            Find your perfect service in plain English
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-cream-75">
            Describe what you need, your Manchester area, and your budget. Servyn AI Match scans
            verified public listings and explains why each provider fits.
          </p>

          <form
            onSubmit={handleSearch}
            className="mt-7 flex flex-col gap-2 rounded-2xl bg-surface p-2 shadow-lift sm:flex-row sm:items-center"
          >
            <div className="flex flex-1 items-center gap-2.5 px-3">
              <Search className="size-4 shrink-0 text-mut" aria-hidden="true" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="e.g. Knotless braids under £80 in Hulme, Saturday morning..."
                aria-label="Describe the service you need"
                className="w-full bg-transparent py-2 text-sm text-ink placeholder:text-mut focus:outline-none"
              />
            </div>
            <div className="flex items-center justify-end gap-2">
              <WhatSentPopover />
              <button
                type="submit"
                disabled={isPending}
                className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-5 py-2.5 text-sm font-semibold text-gold-ink shadow-gold transition-all hover:brightness-105 disabled:opacity-60"
              >
                <Sparkles className="size-4" aria-hidden="true" />
                <span>{isPending ? "Matching..." : "Match Me"}</span>
              </button>
            </div>
          </form>

          <div className="mt-3 flex justify-center">
            <TurnstileWidget action="ai-match" onToken={setTurnstileToken} />
          </div>

          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {EXAMPLE_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => handlePromptClick(prompt)}
                className="cursor-pointer rounded-full border border-cream/20 bg-cream/10 px-3 py-1 text-xs font-medium text-cream-85 transition-colors hover:bg-cream/20 hover:text-cream"
              >
                {prompt}
              </button>
            ))}
          </div>

          <p className="mt-4 text-[11px] text-cream-60">
            Privacy-first grounding: only public listing fields are used — never your personal
            contact or payment details.{" "}
            <Link href="/ai-match/how-it-works" className="underline hover:text-gold-300">
              How AI Match works
            </Link>{" "}
            ·{" "}
            <Link href="/search" className="underline hover:text-gold-300">
              Prefer classic search?
            </Link>
          </p>
        </div>
      </section>

      {/* Results area */}
      <section className="mx-auto max-w-[960px] space-y-6 px-6 py-10 lg:px-8">
        {optedOut ? (
          <ClassicSearchPrompt
            query={query}
            optedOut
            onReenableAi={handleReenableAi}
          />
        ) : null}

        {fallbackNotice ? (
          <div
            role="status"
            className="rounded-md border border-gold-200 bg-butter px-4 py-3 text-sm font-medium text-butter-d"
          >
            {fallbackNotice}
          </div>
        ) : null}

        {isPending ? (
          <div className="grid gap-4" aria-label="Loading matches">
            {[0, 1, 2].map((idx) => (
              <article
                key={idx}
                className="rounded-lg border border-line bg-surface p-5 shadow-soft"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1 space-y-2.5">
                    <div className="h-5 w-36 animate-pulse rounded-full bg-line" />
                    <div className="h-6 w-56 animate-pulse rounded-md bg-line" />
                    <div className="h-4 w-72 animate-pulse rounded-md bg-line" />
                  </div>
                  <div className="size-[70px] animate-pulse rounded-full bg-line" />
                </div>
                <div className="mt-4 h-12 w-full animate-pulse rounded-md bg-line" />
              </article>
            ))}
          </div>
        ) : !submittedQuery ? (
          <div className="rounded-lg border border-line bg-surface p-10 text-center shadow-soft">
            <Sparkles className="mx-auto size-9 text-gold-500" aria-hidden="true" />
            <h2 className="mt-3 font-serif text-xl font-semibold text-ink">
              Describe what you are looking for
            </h2>
            <p className="mx-auto mt-1.5 max-w-md text-sm text-mut">
              Try one of the Manchester prompts above or type your own request to see grounded
              provider matches with transparent pricing.
            </p>
          </div>
        ) : results.length === 0 ? (
          <div className="rounded-lg border border-line bg-surface p-10 text-center shadow-soft">
            <h2 className="font-serif text-xl font-semibold text-ink">
              No exact matches for &ldquo;{submittedQuery}&rdquo;
            </h2>
            <p className="mt-1.5 text-sm text-mut">
              Try broadening your request or browse all verified Manchester providers directly.
            </p>
            <Link
              href="/services"
              className="mt-5 inline-flex items-center gap-1.5 rounded-full bg-leaf-800 px-5 py-2.5 text-xs font-semibold text-cream hover:bg-leaf-700"
            >
              <span>Browse all services</span>
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <p className="text-sm font-semibold text-ink">
                  Top {results.length} matches for{" "}
                  <span className="font-serif italic text-leaf-700">
                    &ldquo;{submittedQuery}&rdquo;
                  </span>
                </p>
                {matchSource === "classic" ? (
                  <span className="rounded-full bg-butter px-2.5 py-0.5 text-[11px] font-bold text-butter-d">
                    Showing classic search results
                  </span>
                ) : null}
              </div>
              <Link href="/services" className="text-xs font-semibold text-leaf-700 hover:underline">
                View full directory →
              </Link>
            </div>

            <div className="grid gap-4">
              {results.map((item) => {
                const clampedScore = Math.max(0, Math.min(100, Math.round(item.score)));
                return (
                  <article
                    key={item.serviceId}
                    className="rounded-lg border border-line bg-surface p-5 shadow-soft transition-colors hover:border-gold-300"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-full bg-mint px-2.5 py-0.5 text-[11px] font-bold text-mint-d">
                            {item.categoryName}
                          </span>
                          {item.verificationStatus === "verified" ? (
                            <span className="rounded-full border border-gold-300 bg-gold-100 px-2.5 py-0.5 text-[11px] font-bold text-butter-d">
                              Verified
                            </span>
                          ) : null}
                        </div>
                        <h2 className="mt-2 font-serif text-xl font-semibold text-ink">
                          {item.vendorName}
                        </h2>
                        <p className="text-sm text-ink-2">{item.serviceTitle}</p>
                        <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-mut">
                          {item.area ? (
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="size-3.5 text-leaf-700" aria-hidden="true" />
                              {item.area}
                            </span>
                          ) : null}
                          {item.ratingAvg !== null ? (
                            <span className="inline-flex items-center gap-1 font-semibold text-ink">
                              <Star
                                className="size-3.5 fill-gold-500 text-gold-500"
                                aria-hidden="true"
                              />
                              {item.ratingAvg.toFixed(1)} ({item.ratingCount})
                            </span>
                          ) : null}
                          <span>{item.durationMinutes} mins</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-4">
                        {item.matchSource === "ai" ? (
                          <div
                            className="relative flex size-[70px] shrink-0 items-center justify-center rounded-full"
                            style={{
                              background: `conic-gradient(var(--color-gold-500) 0 ${clampedScore}%, var(--color-line) ${clampedScore}% 100%)`,
                            }}
                            aria-label={`${clampedScore}% match`}
                          >
                            <div className="flex size-[60px] flex-col items-center justify-center rounded-full bg-surface">
                              <span className="font-serif text-[17px] leading-none font-semibold text-leaf-800">
                                {clampedScore}%
                              </span>
                              <span className="mt-0.5 text-[9px] font-bold uppercase text-mut">
                                Match
                              </span>
                            </div>
                          </div>
                        ) : (
                          <span className="rounded-full bg-mint px-2.5 py-1 text-[11px] font-bold text-mint-d">
                            Relevant match
                          </span>
                        )}

                        <div className="text-right">
                          <p className="text-[11px] font-bold uppercase tracking-wider text-mut">
                            From
                          </p>
                          <p className="font-serif text-2xl font-semibold tabular-nums text-leaf-900">
                            {formatPenceGBP(item.priceMinor)}
                          </p>
                          <p className="text-[11px] text-mut">+10% protected fee</p>
                        </div>
                      </div>
                    </div>

                    {item.matchSource === "ai" && item.reason ? (
                      <WhyRankedPopover
                        reason={item.reason}
                        score={item.score}
                        rank={item.rank}
                      />
                    ) : null}

                    <div className="mt-4 flex flex-wrap items-center justify-end gap-2.5">
                      <Link
                        href={`/services/${item.vendorSlug}`}
                        className="inline-flex items-center gap-1.5 rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-4 py-2 text-xs font-semibold text-gold-ink shadow-gold hover:brightness-105"
                      >
                        <span>View profile &amp; book</span>
                        <ArrowRight className="size-3.5" aria-hidden="true" />
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>

            <div className="flex justify-end">
              <MatchFeedbackDialog query={submittedQuery} matchSource={matchSource} />
            </div>
          </div>
        )}

        {!optedOut ? (
          <ClassicSearchPrompt query={query} onOptOut={handleSessionOptOut} />
        ) : null}
      </section>
    </div>
  );
}
