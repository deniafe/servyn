"use client";

import * as React from "react";
import { ShieldCheck } from "lucide-react";
import { countdownParts } from "@/lib/release-rules";
import { ReportProblemDialog } from "./ReportProblemDialog";
import { WhatHappensAfter48hPopover } from "./WhatHappensAfter48hPopover";

export interface AutoReleaseCountdownBannerProps {
  bookingId: string;
  autoReleaseAtIso: string;
  vendorName: string;
  /** Server-rendered timestamp ISO so SSR and initial client hydration match. */
  initialNowIso?: string;
}

/**
 * U15 (page inventory §4.5 / §12.2.1): the booking-detail auto-release
 * countdown banner shown while the vendor has marked the service complete
 * and the protected payment is still held. Live-ticks from
 * `payments.auto_release_at`.
 */
export function AutoReleaseCountdownBanner({
  bookingId,
  autoReleaseAtIso,
  vendorName,
  initialNowIso,
}: AutoReleaseCountdownBannerProps) {
  const targetMs = new Date(autoReleaseAtIso).getTime();
  const [nowMs, setNowMs] = React.useState<number | null>(() =>
    initialNowIso ? new Date(initialNowIso).getTime() : null,
  );
  const [reportOpen, setReportOpen] = React.useState(false);

  React.useEffect(() => {
    const immediate = window.setTimeout(() => setNowMs(Date.now()), 0);
    const remaining = targetMs - Date.now();
    const tickMs = remaining > 0 && remaining < 5 * 60 * 1000 ? 1_000 : 30_000;
    const id = window.setInterval(() => setNowMs(Date.now()), tickMs);
    return () => {
      window.clearTimeout(immediate);
      window.clearInterval(id);
    };
  }, [targetMs]);

  const remainingMs = nowMs !== null ? targetMs - nowMs : null;
  const parts = remainingMs !== null ? countdownParts(remainingMs) : null;
  const expired = parts?.expired ?? false;
  const countdownText = (() => {
    if (parts === null || remainingMs === null) return null;
    if (parts.hours === 0 && parts.minutes < 5 && remainingMs > 0) {
      const totalSeconds = Math.max(0, Math.floor(remainingMs / 1000));
      const mins = Math.floor(totalSeconds / 60);
      const secs = totalSeconds % 60;
      return `${mins}m ${secs}s`;
    }
    return `${parts.hours}h ${parts.minutes}m`;
  })();

  return (
    <div className="rounded-lg border border-gold-300 bg-gold-50 px-5 py-4 shadow-soft">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 text-[13.5px] font-semibold text-ink">
            <ShieldCheck className="size-4 text-butter-d" aria-hidden="true" />
            {expired
              ? "The confirmation window has closed"
              : `${vendorName} marked this service complete`}
          </p>
          <p className="mt-1 text-[13px] text-ink-2">
            {countdownText === null
              ? `Your protected payment releases to ${vendorName} automatically after 48 hours — unless you confirm or report a problem.`
              : parts?.expired
                ? "Your protected payment is being released to the vendor."
                : `Your protected payment releases to ${vendorName} automatically in ${countdownText} — unless you confirm or report a problem.`}
          </p>
        </div>
        <WhatHappensAfter48hPopover />
      </div>
      {!expired && (
        <div className="mt-3 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setReportOpen(true)}
            className="rounded-full border border-line-2 bg-surface px-4 py-2 text-[13px] font-medium text-ink-2 transition-colors hover:border-blush-d hover:text-blush-d"
          >
            Something wasn&apos;t right — report a problem
          </button>
          <ReportProblemDialog
            open={reportOpen}
            onOpenChange={setReportOpen}
            bookingId={bookingId}
          />
        </div>
      )}
    </div>
  );
}
