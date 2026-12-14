"use client";

import * as React from "react";
import { Download } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ExportJobDto } from "@servyn/shared";

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Europe/London",
  });
}

const STATE_PILL: Record<string, string> = {
  completed: "bg-mint text-mint-d",
  processing: "bg-sky text-sky-d",
  pending: "bg-butter text-butter-d",
  failed: "bg-blush text-blush-d",
};

const KIND_LABEL: Record<string, string> = {
  transactions: "Transactions",
  bookings: "Bookings",
  tax_summary: "Tax summary",
};

interface Props {
  exports: ExportJobDto[];
}

export function PastExportsTable({ exports }: Props) {
  if (exports.length === 0) {
    return (
      <p className="py-6 text-center text-[13px] text-mut">
        No exports yet. Use the builder above to generate your first export.
      </p>
    );
  }

  return (
    <div className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface">
      {/* Header */}
      <div className="grid grid-cols-[1fr_80px_80px_100px_40px] gap-3 bg-surface-2 px-4 py-2.5 text-[11px] font-bold uppercase tracking-wider text-mut">
        <span>Period</span>
        <span>Kind</span>
        <span>Format</span>
        <span>Status</span>
        <span />
      </div>

      {exports.map((job) => (
        <div
          key={job.id}
          className="grid grid-cols-[1fr_80px_80px_100px_40px] items-center gap-3 px-4 py-3"
        >
          <div>
            <p className="text-[13px] font-semibold text-ink">
              {formatDate(job.rangeFrom)} – {formatDate(job.rangeTo)}
            </p>
            <p className="text-[11.5px] text-mut">{formatDate(job.createdAt)}</p>
          </div>

          <span className="text-[12.5px] text-ink-2">{KIND_LABEL[job.kind] ?? job.kind}</span>

          <span className="text-[12.5px] uppercase text-ink-2">{job.format}</span>

          <span
            className={cn(
              "w-fit rounded-full px-2.5 py-0.5 text-[11px] font-bold",
              STATE_PILL[job.state] ?? "bg-surface-2 text-mut",
            )}
          >
            {job.state}
          </span>

          <div>
            {job.state === "completed" && (
              <a
                href={`/api/v1/vendor/exports/${job.id}/download`}
                className="flex size-7 items-center justify-center rounded-full border border-line-2 bg-surface-2 text-ink-2 hover:border-leaf-500 hover:text-ink"
                aria-label="Download export"
              >
                <Download className="size-3.5" />
              </a>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
