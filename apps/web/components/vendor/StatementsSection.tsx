"use client";

import * as React from "react";
import { Download } from "lucide-react";
import { toast } from "@/lib/toast";
import type { VendorStatementDto } from "@servyn/shared";
import { ShareWithAccountantPopover } from "./ShareWithAccountantPopover";

function formatMinorGBP(minor: number): string {
  return `£${(minor / 100).toFixed(2)}`;
}

interface Props {
  statements: VendorStatementDto[];
  onStatementQueued?: () => void;
}

export function StatementsSection({ statements, onStatementQueued }: Props) {
  if (statements.length === 0) {
    return (
      <p className="py-6 text-center text-[13px] text-mut">
        No statements yet. Statements appear once you have released payments.
      </p>
    );
  }

  return (
    <div className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface">
      {/* Header */}
      <div className="grid grid-cols-[1fr_100px_100px_100px_32px] gap-3 bg-surface-2 px-4 py-2.5 text-[11px] font-bold uppercase tracking-wider text-mut">
        <span>Period</span>
        <span>Released</span>
        <span>Platform fee</span>
        <span>Bookings</span>
        <span />
      </div>

      {statements.map((s) => (
        <div
          key={s.periodFrom}
          className="grid grid-cols-[1fr_100px_100px_100px_32px] items-center gap-3 px-4 py-3.5"
        >
          <div>
            <p className="text-[13.5px] font-semibold text-ink">{s.periodLabel}</p>
            <ShareWithAccountantPopover />
          </div>

          <span className="font-serif text-[13.5px] font-semibold text-leaf-800">
            {formatMinorGBP(s.releasedMinor)}
          </span>

          <span className="text-[13px] text-mut">
            {formatMinorGBP(s.platformFeesMinor)}
          </span>

          <span className="text-[13px] text-ink-2">{s.bookingCount}</span>

          {/* Statement PDF — triggers a tax_summary export for the period */}
          <StatementPdfButton
            periodFrom={s.periodFrom}
            periodTo={s.periodTo}
            onQueued={onStatementQueued}
          />
        </div>
      ))}
    </div>
  );
}

function StatementPdfButton({
  periodFrom,
  periodTo,
  onQueued,
}: {
  periodFrom: string;
  periodTo: string;
  onQueued?: (() => void) | undefined;
}) {
  const [submitting, setSubmitting] = React.useState(false);

  async function handleClick() {
    if (submitting) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/v1/vendor/exports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "tax_summary",
          format: "pdf",
          rangeFrom: periodFrom,
          rangeTo: periodTo,
        }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        data?: { exportJobId: string };
        error?: { message?: string };
      };
      if (!res.ok || !data.ok || !data.data?.exportJobId) {
        throw new Error(data.error?.message ?? "Failed to queue statement PDF.");
      }
      toast.success("Statement PDF queued — check Past exports above.");
      onQueued?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to queue statement PDF.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <button
      type="button"
      disabled={submitting}
      onClick={() => void handleClick()}
      className="flex size-7 cursor-pointer items-center justify-center rounded-full border border-line-2 bg-surface-2 text-ink-2 hover:border-leaf-500 hover:text-ink disabled:opacity-50"
      aria-label="Generate statement PDF"
      title="Generate PDF statement"
    >
      <Download className="size-3.5" />
    </button>
  );
}
