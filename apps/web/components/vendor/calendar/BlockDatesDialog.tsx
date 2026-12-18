"use client";

import * as React from "react";
import { Dialog } from "radix-ui";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { ConflictWarning } from "./ConflictWarning";
import { addExceptionAction } from "@/app/(vendor)/vendor/availability/actions";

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
      options.push({ value, label: `${hour12}:${mm} ${ampm}` });
    }
  }
  return options;
}
const TIME_OPTIONS = buildTimeOptions();

// ── Date grid helpers ─────────────────────────────────────────────────────────

interface MonthGrid {
  year: number;
  month: number; // 0-indexed
  label: string;
  days: Array<{ date: string; dayOfMonth: number; isPast: boolean; startOffset: number }>;
}

function buildMonthGrids(): MonthGrid[] {
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const todayStr = today.toISOString().slice(0, 10);

  const grids: MonthGrid[] = [];
  for (let monthOffset = 0; monthOffset < 2; monthOffset++) {
    const ref = new Date(today);
    ref.setUTCMonth(ref.getUTCMonth() + monthOffset, 1);
    const year = ref.getUTCFullYear();
    const month = ref.getUTCMonth();
    const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    const firstDayOfWeek = new Date(Date.UTC(year, month, 1)).getUTCDay();
    // Mon=0 offset: Sun=6, Mon=0…
    const startOffset = (firstDayOfWeek + 6) % 7;

    const days = [];
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      days.push({ date: dateStr, dayOfMonth: d, isPast: dateStr < todayStr, startOffset: d === 1 ? startOffset : 0 });
    }

    const monthLabel = new Date(Date.UTC(year, month, 1)).toLocaleDateString("en-GB", {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    });

    grids.push({ year, month, label: monthLabel, days });
  }
  return grids;
}

// ── Types ─────────────────────────────────────────────────────────────────────

interface BlockDatesDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Initial mode: "block" or "override" */
  initialMode?: "block" | "override";
  /** Pre-selected dates (ISO strings) */
  preselectedDates?: string[];
  /** Active booking dates (ISO strings) for conflict detection */
  activeBookingDates?: string[];
  /** Existing blocked dates */
  blockedDates?: string[];
  /** Existing override dates */
  overrideDates?: string[];
}

export function BlockDatesDialog({
  open,
  onOpenChange,
  initialMode = "block",
  preselectedDates = [],
  activeBookingDates = [],
  blockedDates = [],
  overrideDates = [],
}: BlockDatesDialogProps) {
  const [mode, setMode] = React.useState<"block" | "override">(initialMode);
  const [selected, setSelected] = React.useState<Set<string>>(new Set(preselectedDates));
  const [overrideStart, setOverrideStart] = React.useState("09:00");
  const [overrideEnd, setOverrideEnd] = React.useState("18:00");
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [showConflict, setShowConflict] = React.useState(false);

  const bookingDateSet = new Set(activeBookingDates);
  const oppositeExceptionSet = new Set(mode === "override" ? blockedDates : overrideDates);
  const monthGrids = React.useMemo(() => buildMonthGrids(), []);

  // Reset form state each time the dialog opens (adjust state during render)
  const [prevOpen, setPrevOpen] = React.useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setMode(initialMode);
      setSelected(new Set(preselectedDates));
      setError(null);
      setShowConflict(false);
    }
  }

  function toggleDate(date: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(date)) next.delete(date);
      else if (next.size < 60) next.add(date);
      return next;
    });
  }

  const conflictDates = [...selected].filter((d) => bookingDateSet.has(d));
  const conflictCount = conflictDates.length;
  const conflictEarliest = conflictDates.sort()[0] ?? null;
  const exceptionConflictDates = [...selected].filter((d) => oppositeExceptionSet.has(d));
  const exceptionConflictCount = exceptionConflictDates.length;

  async function handleSave(force = false) {
    if (selected.size === 0) {
      setError("Please select at least one date.");
      return;
    }
    if ((conflictCount > 0 || exceptionConflictCount > 0) && !force) {
      setShowConflict(true);
      return;
    }

    setPending(true);
    setError(null);
    try {
      const result = await addExceptionAction({
        dates: [...selected].sort(),
        exceptionKind: mode === "override" ? "available_override" : "unavailable",
        start: mode === "override" ? overrideStart : undefined,
        end: mode === "override" ? overrideEnd : undefined,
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

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-240 bg-leaf-950/55 backdrop-blur-xs data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
        <Dialog.Content
          className="fixed left-1/2 top-1/2 z-240 w-[min(500px,96vw)] -translate-x-1/2 -translate-y-1/2 rounded-lg border border-line bg-surface p-6 shadow-modal focus:outline-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95"
          aria-describedby={undefined}
        >
          <div className="flex items-center justify-between">
            <Dialog.Title asChild>
              <h3 className="font-serif text-[1.1rem] font-semibold text-ink">
                {mode === "block" ? "Block dates" : "Custom available hours"}
              </h3>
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

          {/* Mode tab strip */}
          <div className="mt-4 flex gap-2">
            {(["block", "override"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={cn(
                  "rounded-full px-4 py-1.5 text-[13px] font-semibold transition-colors",
                  mode === m
                    ? "bg-leaf-900 text-cream"
                    : "border border-line-2 bg-surface-2 text-ink-2 hover:bg-surface",
                )}
              >
                {m === "block" ? "Block dates" : "Override hours"}
              </button>
            ))}
          </div>

          <p className="mt-2 text-[12.5px] text-mut">
            {mode === "block"
              ? "Selected dates will be marked unavailable — customers won't be able to book on those days."
              : "Set custom working hours for specific dates, overriding your regular schedule."}
          </p>

          {/* Date grids */}
          <div className="mt-4 max-h-[320px] overflow-y-auto space-y-5">
            {monthGrids.map((grid) => (
              <div key={`${grid.year}-${grid.month}`}>
                <p className="mb-2 text-[13px] font-semibold text-ink">{grid.label}</p>
                {/* Day-of-week headers */}
                <div className="mb-1 grid grid-cols-7 gap-1">
                  {["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((d) => (
                    <div
                      key={d}
                      className="text-center text-[11px] font-semibold uppercase text-mut"
                    >
                      {d}
                    </div>
                  ))}
                </div>
                {/* Day cells */}
                <div className="grid grid-cols-7 gap-1">
                  {/* Fill offset for first row */}
                  {grid.days[0] &&
                    Array.from({ length: (grid.days[0].startOffset + 6) % 7 }).map((_, i) => (
                      <div key={`pad-${i}`} />
                    ))}
                  {grid.days.map((day) => {
                    const isSelected = selected.has(day.date);
                    const isConflict = bookingDateSet.has(day.date);
                    return (
                      <button
                        key={day.date}
                        type="button"
                        disabled={day.isPast}
                        onClick={() => toggleDate(day.date)}
                        title={isConflict ? "Has active booking" : undefined}
                        className={cn(
                          "relative flex h-8 w-full items-center justify-center rounded-md text-[13px] font-medium transition-colors",
                          day.isPast
                            ? "cursor-not-allowed text-mut opacity-40"
                            : isSelected
                              ? "border border-gold-500 bg-gold-50 font-semibold text-ink"
                              : "border border-line bg-surface text-ink hover:bg-surface-2",
                        )}
                      >
                        {day.dayOfMonth}
                        {isConflict && !day.isPast && (
                          <span className="absolute bottom-0.5 right-0.5 size-1.5 rounded-full bg-gold-500" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          {selected.size > 0 && (
            <p className="mt-2 text-[12.5px] text-mut">
              {selected.size} date{selected.size > 1 ? "s" : ""} selected
              {selected.size >= 60 && " (maximum)"}
            </p>
          )}

          {/* Override hours */}
          {mode === "override" && (
            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1">
                <label className="text-[12px] font-semibold uppercase tracking-wide text-mut">
                  Start time
                </label>
                <select
                  value={overrideStart}
                  onChange={(e) => setOverrideStart(e.target.value)}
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
                  value={overrideEnd}
                  onChange={(e) => setOverrideEnd(e.target.value)}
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
          )}

          {/* Conflict warning */}
          {showConflict && conflictCount > 0 && (
            <div className="mt-4">
              <ConflictWarning
                count={conflictCount}
                earliestDate={conflictEarliest}
                onSaveAnyway={() => handleSave(true)}
                onCancel={() => setShowConflict(false)}
              />
            </div>
          )}

          {showConflict && exceptionConflictCount > 0 && (
            <div className="mt-4 rounded-md border border-gold-300 bg-butter/40 p-4 text-[13px] text-butter-d">
              <p className="font-semibold">
                {exceptionConflictCount} selected date{exceptionConflictCount === 1 ? "" : "s"}{" "}
                currently {mode === "override" ? "blocked" : "using custom hours"} will be overwritten.
              </p>
              {conflictCount === 0 && (
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => handleSave(true)}
                    className="cursor-pointer rounded-full bg-leaf-800 px-3.5 py-1.5 text-[12px] font-semibold text-cream hover:bg-leaf-700"
                  >
                    Overwrite anyway
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowConflict(false)}
                    className="cursor-pointer rounded-full border border-line-2 bg-surface px-3.5 py-1.5 text-[12px] font-semibold text-ink-2"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Error */}
          {error && (
            <p className="mt-3 rounded-md border border-danger/30 bg-blush px-3 py-2 text-[13px] text-blush-d">
              {error}
            </p>
          )}

          {/* Footer */}
          <div className="mt-5 flex items-center justify-end gap-3 border-t border-line pt-5">
            <Dialog.Close asChild>
              <button
                type="button"
                className="rounded-full border border-line-2 bg-surface px-5 py-2 text-[13.5px] font-medium text-ink-2 hover:bg-surface-2 active:scale-[0.97]"
              >
                Cancel
              </button>
            </Dialog.Close>
            <button
              type="button"
              onClick={() => handleSave(false)}
              disabled={pending || selected.size === 0}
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
