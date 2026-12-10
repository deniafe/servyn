"use client";

import * as React from "react";
import { TriangleAlert } from "lucide-react";

interface ConflictWarningProps {
  count: number;
  earliestDate: string | null;
  onSaveAnyway: () => void;
  onCancel: () => void;
}

function formatDate(isoDate: string): string {
  try {
    return new Date(`${isoDate}T00:00:00.000Z`).toLocaleDateString("en-GB", {
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });
  } catch {
    return isoDate;
  }
}

export function ConflictWarning({
  count,
  earliestDate,
  onSaveAnyway,
  onCancel,
}: ConflictWarningProps) {
  if (count === 0) return null;

  return (
    <div className="rounded-md border border-gold-300 bg-gold-50 p-3">
      <div className="flex gap-2">
        <TriangleAlert className="mt-0.5 size-4 shrink-0 text-gold-600" aria-hidden />
        <div className="flex-1 text-[13px] text-ink-2">
          <span className="font-semibold text-ink">
            {count} existing booking{count > 1 ? "s" : ""} affected.
          </span>
          {earliestDate && (
            <span>
              {" "}
              Earliest: <span className="font-medium text-ink">{formatDate(earliestDate)}</span>.
            </span>
          )}
          <p className="mt-1 text-[12.5px] text-mut">
            Existing bookings won&apos;t be cancelled — only future slot availability changes.
          </p>
        </div>
      </div>
      <div className="mt-3 flex items-center gap-2">
        <button
          type="button"
          onClick={onSaveAnyway}
          className="rounded-full bg-leaf-800 px-3 py-1.5 text-[13px] font-semibold text-cream hover:bg-leaf-700 active:scale-[0.97]"
        >
          Save anyway
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="rounded-full border border-line-2 bg-surface px-3 py-1.5 text-[13px] font-medium text-ink-2 hover:bg-surface-2 active:scale-[0.97]"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
