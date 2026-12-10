"use client";

import * as React from "react";
import { Dialog } from "radix-ui";
import { X } from "lucide-react";
import type { ConflictResult } from "@servyn/domain-booking";
import { ConflictWarning } from "./ConflictWarning";
import {
  upsertWeekdayRuleAction,
  deleteWeekdayRulesAction,
  type AvailabilityActionResult,
} from "@/app/(vendor)/vendor/availability/actions";

// ── Time select helpers ───────────────────────────────────────────────────────

function buildTimeOptions(): Array<{ value: string; label: string }> {
  const options: Array<{ value: string; label: string }> = [];
  for (let h = 0; h < 24; h++) {
    for (let m = 0; m < 60; m += 15) {
      const hh = String(h).padStart(2, "0");
      const mm = String(m).padStart(2, "0");
      const value = `${hh}:${mm}`;
      const hour12 = h % 12 === 0 ? 12 : h % 12;
      const ampm = h < 12 ? "am" : "pm";
      const label = `${hour12}:${mm} ${ampm}`;
      options.push({ value, label });
    }
  }
  return options;
}

const TIME_OPTIONS = buildTimeOptions();

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

// ── Types ─────────────────────────────────────────────────────────────────────

interface EditDaySheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  weekday: number; // 0=Sun … 6=Sat
  /** Pre-populated from existing rule, or null for a new day */
  existingStart: string | null;
  existingEnd: string | null;
  existingEffectiveFrom: string | null;
  existingEffectiveTo: string | null;
  /** Conflict data pre-computed or fetched on open */
  conflict: ConflictResult;
}

export function EditDaySheet({
  open,
  onOpenChange,
  weekday,
  existingStart,
  existingEnd,
  existingEffectiveFrom,
  existingEffectiveTo,
  conflict,
}: EditDaySheetProps) {
  const [start, setStart] = React.useState(existingStart ?? "09:00");
  const [end, setEnd] = React.useState(existingEnd ?? "18:00");
  const [effectiveFrom, setEffectiveFrom] = React.useState(existingEffectiveFrom ?? "");
  const [effectiveTo, setEffectiveTo] = React.useState(existingEffectiveTo ?? "");
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [showConflict, setShowConflict] = React.useState(false);

  // Reset state when sheet opens with new data
  const [prevOpen, setPrevOpen] = React.useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setStart(existingStart ?? "09:00");
      setEnd(existingEnd ?? "18:00");
      setEffectiveFrom(existingEffectiveFrom ?? "");
      setEffectiveTo(existingEffectiveTo ?? "");
      setError(null);
      setShowConflict(false);
    }
  }

  async function handleSave(force = false) {
    // If there are conflicts and user hasn't acknowledged, show conflict warning first
    if (conflict.count > 0 && !force) {
      setShowConflict(true);
      return;
    }

    setPending(true);
    setError(null);
    try {
      const result = await upsertWeekdayRuleAction({
        weekday,
        start,
        end,
        effectiveFrom: effectiveFrom || undefined,
        effectiveTo: effectiveTo || undefined,
      });
      if (!result.ok) {
        setError(result.error.message);
      } else {
        onOpenChange(false);
      }
    } finally {
      setPending(false);
    }
  }

  async function handleRemoveDay() {
    setPending(true);
    setError(null);
    try {
      const result = await deleteWeekdayRulesAction(weekday);
      if (!result.ok) {
        setError(result.error.message);
      } else {
        onOpenChange(false);
      }
    } finally {
      setPending(false);
    }
  }

  const dayName = DAYS[weekday] ?? "Day";

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-200 bg-leaf-950/55 backdrop-blur-xs data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
        <Dialog.Content
          className="fixed inset-y-0 right-0 z-200 flex w-[min(430px,94vw)] flex-col rounded-l-lg border-l border-line bg-surface p-6 shadow-drawer focus:outline-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:slide-out-to-right data-[state=open]:slide-in-from-right"
          aria-describedby={undefined}
        >
          <div className="flex items-center justify-between">
            <Dialog.Title asChild>
              <h3 className="font-serif text-[1.1rem] font-semibold text-ink">{dayName}</h3>
            </Dialog.Title>
            <Dialog.Close asChild>
              <button
                className="size-8 rounded-full border border-line bg-surface-2 text-mut hover:text-ink"
                aria-label="Close"
              >
                <X className="mx-auto size-4" />
              </button>
            </Dialog.Close>
          </div>

          <div className="mt-6 flex flex-1 flex-col gap-5 overflow-y-auto">
            {/* Time range */}
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1">
                <label className="text-[12px] font-semibold uppercase tracking-wide text-mut">
                  Start time
                </label>
                <select
                  value={start}
                  onChange={(e) => setStart(e.target.value)}
                  className="rounded-md border-[1.5px] border-line-2 bg-surface-2 px-3 py-2.5 text-[14px] text-ink focus:border-gold-500 focus:bg-surface focus:outline-none"
                >
                  {TIME_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[12px] font-semibold uppercase tracking-wide text-mut">
                  End time
                </label>
                <select
                  value={end}
                  onChange={(e) => setEnd(e.target.value)}
                  className="rounded-md border-[1.5px] border-line-2 bg-surface-2 px-3 py-2.5 text-[14px] text-ink focus:border-gold-500 focus:bg-surface focus:outline-none"
                >
                  {TIME_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Effective date range (optional) */}
            <div className="rounded-md border border-line bg-surface-2 p-3">
              <p className="mb-2 text-[12px] font-semibold uppercase tracking-wide text-mut">
                Date range (optional)
              </p>
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <label className="text-[12px] text-mut">Applies from</label>
                  <input
                    type="date"
                    value={effectiveFrom}
                    onChange={(e) => setEffectiveFrom(e.target.value)}
                    className="rounded-md border-[1.5px] border-line-2 bg-surface px-3 py-2 text-[13px] text-ink focus:border-gold-500 focus:outline-none"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-[12px] text-mut">Applies until</label>
                  <input
                    type="date"
                    value={effectiveTo}
                    onChange={(e) => setEffectiveTo(e.target.value)}
                    className="rounded-md border-[1.5px] border-line-2 bg-surface px-3 py-2 text-[13px] text-ink focus:border-gold-500 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Conflict warning */}
            {showConflict && conflict.count > 0 && (
              <ConflictWarning
                count={conflict.count}
                earliestDate={conflict.earliestDate}
                onSaveAnyway={() => handleSave(true)}
                onCancel={() => setShowConflict(false)}
              />
            )}

            {/* Error */}
            {error && (
              <p className="rounded-md border border-danger/30 bg-blush px-3 py-2 text-[13px] text-blush-d">
                {error}
              </p>
            )}
          </div>

          {/* Footer actions */}
          <div className="mt-6 flex items-center justify-between gap-3 border-t border-line pt-5">
            <button
              type="button"
              onClick={handleRemoveDay}
              disabled={pending}
              className="rounded-full border border-danger/30 px-4 py-2 text-[13px] font-medium text-blush-d hover:bg-blush disabled:opacity-50"
            >
              Remove day
            </button>
            <button
              type="button"
              onClick={() => handleSave(false)}
              disabled={pending}
              className="rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-5 py-2 text-[13.5px] font-semibold text-gold-ink shadow-gold hover:brightness-110 active:scale-[0.97] disabled:opacity-60"
            >
              {pending ? "Saving…" : "Save"}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
