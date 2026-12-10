"use client";

import * as React from "react";
import { CalendarDays, Pencil } from "lucide-react";
import type { AvailabilityRule, ConflictResult } from "@servyn/domain-booking";
import { cn } from "@/lib/utils";
import { EditDaySheet } from "./EditDaySheet";
import { RecurringRulesDialog } from "./RecurringRulesDialog";
import { ConflictWarning } from "./ConflictWarning";
import { deleteWeekdayRulesAction } from "@/app/(vendor)/vendor/availability/actions";

const WEEKDAYS = [
  { weekday: 1, label: "Monday" },
  { weekday: 2, label: "Tuesday" },
  { weekday: 3, label: "Wednesday" },
  { weekday: 4, label: "Thursday" },
  { weekday: 5, label: "Friday" },
  { weekday: 6, label: "Saturday" },
  { weekday: 0, label: "Sunday" },
];

interface WorkingHoursGridProps {
  rules: AvailabilityRule[];
  /** Overall conflict data (count across all weekdays, for RecurringRulesDialog) */
  overallConflict: ConflictResult;
  /** Per-weekday (0=Sun…6=Sat) conflicts with active bookings in the next 90 days */
  conflictsByWeekday?: Record<number, ConflictResult>;
}

export function WorkingHoursGrid({
  rules,
  overallConflict,
  conflictsByWeekday = {},
}: WorkingHoursGridProps) {
  const [editSheet, setEditSheet] = React.useState<{
    weekday: number;
    existingStart: string | null;
    existingEnd: string | null;
    existingEffectiveFrom: string | null;
    existingEffectiveTo: string | null;
    conflict: ConflictResult;
  } | null>(null);
  const [recurringOpen, setRecurringOpen] = React.useState(false);
  const [togglingDay, setTogglingDay] = React.useState<number | null>(null);
  const [toggleError, setToggleError] = React.useState<string | null>(null);
  const [pendingOff, setPendingOff] = React.useState<number | null>(null);

  const ruleByWeekday = new Map<number, AvailabilityRule>();
  for (const rule of rules) {
    // Keep the first rule per weekday (vendors have one rule per day in U12)
    if (!ruleByWeekday.has(rule.weekday)) {
      ruleByWeekday.set(rule.weekday, rule);
    }
  }

  async function handleToggleOff(weekday: number) {
    setPendingOff(null);
    setToggleError(null);
    setTogglingDay(weekday);
    try {
      const result = await deleteWeekdayRulesAction(weekday);
      if (!result.ok) setToggleError(result.error.message);
    } catch {
      setToggleError("Could not update this day. Please try again.");
    } finally {
      setTogglingDay(null);
    }
  }

  function requestToggleOff(weekday: number) {
    const conflict = conflictsByWeekday[weekday];
    if (conflict && conflict.count > 0) {
      setPendingOff(weekday);
      return;
    }
    void handleToggleOff(weekday);
  }

  function handleToggleOn(weekday: number) {
    // Open EditDaySheet pre-filled with defaults
    setEditSheet({
      weekday,
      existingStart: "09:00",
      existingEnd: "18:00",
      existingEffectiveFrom: null,
      existingEffectiveTo: null,
      conflict: conflictsByWeekday[weekday] ?? { count: 0, earliestDate: null },
    });
  }

  function handleEditDay(weekday: number, rule: AvailabilityRule) {
    setEditSheet({
      weekday,
      existingStart: rule.start,
      existingEnd: rule.end,
      existingEffectiveFrom: rule.effectiveFrom
        ? rule.effectiveFrom.toISOString().slice(0, 10)
        : null,
      existingEffectiveTo: rule.effectiveTo
        ? rule.effectiveTo.toISOString().slice(0, 10)
        : null,
      conflict: conflictsByWeekday[weekday] ?? { count: 0, earliestDate: null },
    });
  }

  return (
    <div>
      {/* Header with advanced link */}
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <CalendarDays className="size-5 text-leaf-600" />
          <h2 className="text-[16px] font-semibold text-ink">Working hours</h2>
        </div>
        <button
          type="button"
          onClick={() => setRecurringOpen(true)}
          className="text-[13px] font-medium text-leaf-600 hover:text-leaf-700 hover:underline"
        >
          Advanced: recurring rules
        </button>
      </div>

      {/* Day rows */}
      <div className="rounded-lg border border-line bg-surface shadow-soft">
        {WEEKDAYS.map(({ weekday, label }, idx) => {
          const rule = ruleByWeekday.get(weekday);
          const hasRule = !!rule;
          const isToggling = togglingDay === weekday;

          return (
            <div
              key={weekday}
              className={cn(
                "flex items-center gap-3 px-5 py-3.5",
                idx < WEEKDAYS.length - 1 && "border-b border-line",
              )}
            >
              {/* Day name */}
              <span className="w-24 shrink-0 text-[14px] font-semibold text-ink">{label}</span>

              {/* Toggle switch */}
              <button
                role="switch"
                aria-checked={hasRule}
                aria-label={`${hasRule ? "Disable" : "Enable"} ${label}`}
                type="button"
                disabled={isToggling}
                onClick={() => {
                  if (hasRule) requestToggleOff(weekday);
                  else handleToggleOn(weekday);
                }}
                className={cn(
                  "relative h-5 w-9 shrink-0 rounded-full transition-colors disabled:opacity-60",
                  hasRule ? "bg-leaf-600" : "bg-line-2",
                )}
              >
                <span
                  className={cn(
                    "absolute top-0.5 h-4 w-4 rounded-full bg-surface shadow transition-transform",
                    hasRule ? "left-[18px]" : "left-0.5",
                  )}
                />
              </button>

              {/* Time or unavailable label */}
              <div className="flex-1 text-[13px]">
                {hasRule ? (
                  <span className="text-ink-2">
                    {rule.start} – {rule.end}
                  </span>
                ) : (
                  <span className="text-mut">Unavailable — no bookings</span>
                )}
              </div>

              {/* Edit button */}
              {hasRule && (
                <button
                  type="button"
                  onClick={() => handleEditDay(weekday, rule)}
                  className="flex items-center gap-1.5 rounded-full border border-line-2 bg-surface-2 px-3 py-1.5 text-[12.5px] font-medium text-ink-2 hover:bg-surface hover:text-ink"
                >
                  <Pencil className="size-3" />
                  Edit
                </button>
              )}
            </div>
          );
        })}
      </div>

      {pendingOff !== null && (
        <div className="mt-3">
          <ConflictWarning
            count={conflictsByWeekday[pendingOff]?.count ?? 0}
            earliestDate={conflictsByWeekday[pendingOff]?.earliestDate ?? null}
            onSaveAnyway={() => void handleToggleOff(pendingOff)}
            onCancel={() => setPendingOff(null)}
          />
        </div>
      )}
      {toggleError && <p className="mt-2 text-[12.5px] text-blush-d">{toggleError}</p>}

      {/* EditDaySheet */}
      {editSheet && (
        <EditDaySheet
          open={!!editSheet}
          onOpenChange={(open) => !open && setEditSheet(null)}
          weekday={editSheet.weekday}
          existingStart={editSheet.existingStart}
          existingEnd={editSheet.existingEnd}
          existingEffectiveFrom={editSheet.existingEffectiveFrom}
          existingEffectiveTo={editSheet.existingEffectiveTo}
          conflict={editSheet.conflict}
        />
      )}

      {/* RecurringRulesDialog */}
      <RecurringRulesDialog
        open={recurringOpen}
        onOpenChange={setRecurringOpen}
        existingRules={rules}
        conflictCount={overallConflict.count}
        conflictEarliest={overallConflict.earliestDate}
      />
    </div>
  );
}
