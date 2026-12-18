"use client";

import * as React from "react";
import { Plus, X } from "lucide-react";
import type { AvailabilityException } from "@servyn/domain-booking";
import { BlockDatesDialog } from "./BlockDatesDialog";
import { deleteExceptionAction } from "@/app/(vendor)/vendor/availability/actions";

interface BlockedDatesSectionProps {
  exceptions: AvailabilityException[];
  mode: "block" | "override";
  /** Active booking dates for conflict indicators */
  activeBookingDates?: string[];
  /** Existing blocked dates */
  blockedDates?: string[];
  /** Existing custom override dates */
  overrideDates?: string[];
}

function formatExceptionDate(date: Date): string {
  return date.toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function BlockedDatesSection({
  exceptions,
  mode,
  activeBookingDates = [],
  blockedDates = [],
  overrideDates = [],
}: BlockedDatesSectionProps) {
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [deleting, setDeleting] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  async function handleDelete(id: string) {
    setDeleting(id);
    setError(null);
    try {
      const result = await deleteExceptionAction(id);
      if (!result.ok) setError(result.error.message);
    } finally {
      setDeleting(null);
    }
  }

  const isBlock = mode === "block";
  const title = isBlock ? "Blocked dates" : "Custom available dates";
  const addLabel = isBlock ? "Block dates" : "+ Add available override";
  const emptyMsg = isBlock ? "No blocked dates yet." : "No custom overrides yet.";

  return (
    <div>
      {/* Section header */}
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-[16px] font-semibold text-ink">{title}</h2>
        <button
          type="button"
          onClick={() => setDialogOpen(true)}
          className={
            isBlock
              ? "rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-4 py-2 text-[13px] font-semibold text-gold-ink shadow-gold hover:brightness-110 active:scale-[0.97]"
              : "flex items-center gap-1 text-[13px] font-medium text-leaf-600 hover:text-leaf-700 hover:underline"
          }
        >
          {isBlock && <Plus className="mr-1 inline size-3.5" />}
          {addLabel}
        </button>
      </div>

      {/* List */}
      {exceptions.length === 0 ? (
        <div className="rounded-lg border border-line bg-surface px-5 py-4 text-[13.5px] text-mut shadow-soft">
          {emptyMsg}
        </div>
      ) : (
        <div className="rounded-lg border border-line bg-surface shadow-soft divide-y divide-line overflow-hidden">
          {exceptions.map((ex) => (
            <div key={ex.id as string} className="flex items-center justify-between gap-3 px-5 py-3.5">
              <div>
                <p className="text-[14px] font-semibold text-ink">
                  {formatExceptionDate(ex.date)}
                </p>
                {mode === "override" && ex.start && ex.end && (
                  <p className="text-[12.5px] text-mut">
                    {ex.start} – {ex.end}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => handleDelete(ex.id as string)}
                disabled={deleting === (ex.id as string)}
                aria-label="Remove"
                className="size-7 rounded-full border border-line bg-surface-2 text-mut hover:border-danger/30 hover:text-blush-d disabled:opacity-50"
              >
                <X className="mx-auto size-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      {error && (
        <p className="mt-2 text-[12.5px] text-blush-d">{error}</p>
      )}

      {/* BlockDatesDialog */}
      <BlockDatesDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        initialMode={mode}
        activeBookingDates={activeBookingDates}
        blockedDates={blockedDates}
        overrideDates={overrideDates}
      />
    </div>
  );
}
