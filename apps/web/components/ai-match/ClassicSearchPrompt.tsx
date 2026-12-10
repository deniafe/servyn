"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";

export interface ClassicSearchPromptProps {
  query?: string | undefined;
  optedOut?: boolean | undefined;
  onOptOut?: (() => void) | undefined;
  onReenableAi?: (() => void) | undefined;
}

export function ClassicSearchPrompt({
  query,
  optedOut,
  onOptOut,
  onReenableAi,
}: ClassicSearchPromptProps) {
  const searchHref = query?.trim()
    ? `/search?q=${encodeURIComponent(query.trim())}`
    : "/search";

  if (optedOut) {
    return (
      <div className="rounded-lg border border-line bg-surface p-6 text-center shadow-soft">
        <p className="font-serif text-lg font-semibold text-ink">
          Classic search mode is active for this session
        </p>
        <p className="mt-1 text-sm text-mut">
          You opted out of AI Match for this browser session.
        </p>
        <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
          <Link
            href={searchHref}
            className="inline-flex items-center gap-1.5 rounded-full bg-leaf-800 px-5 py-2.5 text-xs font-semibold text-cream hover:bg-leaf-700"
          >
            <span>Open classic search</span>
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
          {onReenableAi ? (
            <button
              type="button"
              onClick={onReenableAi}
              className="cursor-pointer rounded-full border border-line-2 bg-surface px-4 py-2 text-xs font-semibold text-ink-2 hover:border-gold-500"
            >
              Use AI Match again
            </button>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-surface px-5 py-4 text-xs text-ink-2 shadow-soft">
      <span>
        Prefer keyword &amp; postcode filtering without AI?{" "}
        <Link href={searchHref} className="font-semibold text-leaf-700 underline hover:text-leaf-800">
          Prefer classic search?
        </Link>
      </span>
      {onOptOut ? (
        <button
          type="button"
          onClick={onOptOut}
          className="cursor-pointer font-semibold text-mut underline hover:text-ink"
        >
          Switch off AI Match for this session
        </button>
      ) : null}
    </div>
  );
}
