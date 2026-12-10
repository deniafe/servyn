"use client";

import { useEffect } from "react";
import Link from "next/link";
import * as Sentry from "@sentry/nextjs";
import { SiteHeader } from "@/components/home/SiteHeader";
import { SiteFooter } from "@/components/home/SiteFooter";

export default function MarketingError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <div className="flex min-h-screen flex-col bg-cream text-ink">
      <SiteHeader />

      <main className="flex flex-1 flex-col items-center justify-center px-6 pt-[var(--sv-hdr-h)] pb-24 text-center">
        <p className="font-serif text-[7rem] font-semibold leading-none text-leaf-900 opacity-15 select-none">
          500
        </p>
        <h1 className="mt-4 font-serif text-[clamp(1.6rem,3vw,2.2rem)] font-semibold leading-tight text-ink">
          Something went wrong
        </h1>
        <p className="mt-3 max-w-[42ch] text-[15px] leading-[1.6] text-mut">
          An unexpected error occurred. Try again or go back to the home page.
        </p>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
          <button
            onClick={reset}
            className="inline-flex items-center justify-center rounded-full bg-leaf-800 px-6 py-3 text-sm font-semibold text-cream transition-colors hover:bg-leaf-700 active:scale-[0.97]"
          >
            Try again
          </button>
          <Link
            href="/"
            className="inline-flex items-center justify-center text-sm font-semibold text-leaf-700 transition-colors hover:text-leaf-900"
          >
            Back to home →
          </Link>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
