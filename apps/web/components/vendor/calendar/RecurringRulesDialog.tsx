"use client";

import * as React from "react";
import { Dialog } from "radix-ui";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { ConflictWarning } from "./ConflictWarning";
import { replaceAllRulesAction } from "@/app/(vendor)/vendor/availability/actions";
import type { AvailabilityRule } from "@servyn/domain-booking";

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

const WEEKDAYS = [
  { weekday: 1, label: "Monday" },
  { weekday: 2, label: "Tuesday" },
  { weekday: 3, label: "Wednesday" },
  { weekday: 4, label: "Thursday" },
  { weekday: 5, label: "Friday" },
  { weekday: 6, label: "Saturday" },
  { weekday: 0, label: "Sunday" },
];

interface DayState {
  enabled: boolean;
  start: string;
  end: string;
}

interface RecurringRulesDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  existingRules: AvailabilityRule[];
  /** Count and earliest date of conflicting bookings across all weekdays */
  conflictCount: number;
  conflictEarliest: string | null;
}

export function RecurringRulesDialog({
  open,
  onOpenChange,
  existingRules,
  conflictCount,
  conflictEarliest,
}: RecurringRulesDialogProps) {
  const buildInitialState = React.useCallback((): Record<number, DayState> => {
    const state: Record<number, DayState> = {};
    for (const wd of WEEKDAYS) {
      const rule = existingRules.find((r) => r.weekday === wd.weekday);
      state[wd.weekday] = {
        enabled: !!rule,
        start: rule?.start ?? "09:00",
        end: rule?.end ?? "18:00",
      };
    }
    return state;
  }, [existingRules]);

  const [days, setDays] = React.useState<Record<number, DayState>>(buildInitialState);
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [showConflict, setShowConflict] = React.useState(false);

  // Reset form state each time the dialog opens (adjust state during render)
  const [prevOpen, setPrevOpen] = React.useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setDays(buildInitialState());
      setError(null);
      setShowConflict(false);
    }
  }

  function setDay(weekday: number, patch: Partial<DayState>) {
    setDays((prev) => ({
      ...prev,
      [weekday]: { ...prev[weekday]!, ...patch },
    }));
  }

  async function handleSave(force = false) {
    if (conflictCount > 0 && !force) {
      setShowConflict(true);
      return;
    }

    const rules = WEEKDAYS.filter((wd) => days[wd.weekday]?.enabled).map((wd) => ({
      weekday: wd.weekday,
      start: days[wd.weekday]!.start,
      end: days[wd.weekday]!.end,
    }));

    setPending(true);
    setError(null);
    try {
      const result = await replaceAllRulesAction(rules);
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
          className="fixed left-1/2 top-1/2 z-240 w-[min(540px,96vw)] -translate-x-1/2 -translate-y-1/2 rounded-lg border border-line bg-surface p-6 shadow-modal focus:outline-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95"
          aria-describedby={undefined}
        >
          <div className="flex items-center justify-between">
            <Dialog.Title asChild>
              <h3 className="font-serif text-[1.1rem] font-semibold text-ink">
                Recurring schedule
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
          <p className="mt-1 text-[13px] text-mut">
            Set your regular working hours for each day of the week. Saving will replace all current
            weekday rules.
          </p>

          <div className="mt-5 divide-y divide-line">
            {WEEKDAYS.map(({ weekday, label }) => {
              const day = days[weekday]!;
              return (
                <div key={weekday} className="flex items-center gap-3 py-3">
                  {/* Checkbox */}
                  <input
                    type="checkbox"
                    id={`wd-${weekday}`}
                    checked={day.enabled}
                    onChange={(e) => setDay(weekday, { enabled: e.target.checked })}
                    className="size-4 accent-leaf-600"
                  />
                  <label
                    htmlFor={`wd-${weekday}`}
                    className={cn(
                      "w-24 text-[14px] font-semibold",
                      day.enabled ? "text-ink" : "text-mut",
                    )}
                  >
                    {label}
                  </label>
                  <select
                    value={day.start}
                    disabled={!day.enabled}
                    onChange={(e) => setDay(weekday, { start: e.target.value })}
                    className="flex-1 rounded-md border-[1.5px] border-line-2 bg-surface-2 px-2 py-2 text-[13px] text-ink focus:border-gold-500 focus:bg-surface focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {TIME_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                  <span className="text-[13px] text-mut">–</span>
                  <select
                    value={day.end}
                    disabled={!day.enabled}
                    onChange={(e) => setDay(weekday, { end: e.target.value })}
                    className="flex-1 rounded-md border-[1.5px] border-line-2 bg-surface-2 px-2 py-2 text-[13px] text-ink focus:border-gold-500 focus:bg-surface focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {TIME_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>
              );
            })}
          </div>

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
              disabled={pending}
              className="rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-5 py-2 text-[13.5px] font-semibold text-gold-ink shadow-gold hover:brightness-110 active:scale-[0.97] disabled:opacity-60"
            >
              {pending ? "Saving…" : "Replace all rules"}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
