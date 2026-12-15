"use client";

import * as React from "react";

export interface DaySlotsDto {
  readonly date: string;
  readonly slots: string[];
}

export interface DateTimeSlotPickerProps {
  serviceId: string;
  selected: string | null;
  onSelect: (isoDateTime: string) => void;
}

interface SlotsResponse {
  serviceId: string;
  from: string;
  to: string;
  days: DaySlotsDto[];
}

const DAY_MS = 86_400_000;

function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function dayLabel(iso: string): { weekday: string; day: string; month: string } {
  const d = new Date(`${iso}T00:00:00.000Z`);
  return {
    weekday: d.toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" }),
    day: d.toLocaleDateString("en-GB", { day: "numeric", timeZone: "UTC" }),
    month: d.toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" }),
  };
}

function slotLabel(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleTimeString("en-GB", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "UTC",
  });
}

/** Step 2: date pills (next 60 days) + time slots from the live slots API. */
export function DateTimeSlotPicker({ serviceId, selected, onSelect }: DateTimeSlotPickerProps) {
  const [slots, setSlots] = React.useState<DaySlotsDto[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [failed, setFailed] = React.useState(false);
  const [activeDate, setActiveDate] = React.useState<string | null>(
    selected ? selected.slice(0, 10) : null,
  );

  const [prevServiceId, setPrevServiceId] = React.useState(serviceId);
  if (serviceId !== prevServiceId) {
    setPrevServiceId(serviceId);
    setLoading(true);
    setFailed(false);
  }

  React.useEffect(() => {
    let cancelled = false;
    const now = new Date();
    const from = isoDate(now);
    const to = isoDate(new Date(now.getTime() + 60 * DAY_MS));
    fetch(`/api/v1/services/${serviceId}/slots?from=${from}&to=${to}`)
      .then((res) => (res.ok ? (res.json() as Promise<SlotsResponse>) : null))
      .then((data) => {
        if (cancelled) return;
        if (!data) {
          setFailed(true);
          setSlots([]);
          return;
        }
        setFailed(false);
        setSlots(data.days);
        const firstAvailable = data.days.find((d) => d.slots.length > 0);
        setActiveDate((prev) => prev ?? firstAvailable?.date ?? null);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [serviceId]);

  if (loading) {
    return (
      <div className="space-y-3">
        <div className="flex gap-2">
          {Array.from({ length: 7 }).map((_, i) => (
            <div key={i} className="h-16 w-16 animate-pulse rounded-md bg-line" />
          ))}
        </div>
        <div className="h-10 w-48 animate-pulse rounded-md bg-line" />
      </div>
    );
  }

  if (failed) {
    return (
      <p className="rounded-md border border-danger/30 bg-blush px-3 py-2.5 text-[13px] text-blush-d">
        Live availability is temporarily unavailable. Please try again shortly.
      </p>
    );
  }

  const availableDays = slots.filter((d) => d.slots.length > 0);

  if (availableDays.length === 0) {
    return (
      <p className="rounded-md border border-gold-300 bg-gold-50 px-3 py-2.5 text-[13px] text-ink-2">
        This vendor has no bookable slots in the next 60 days. Try another
        service or check back soon.
      </p>
    );
  }

  const active = availableDays.find((d) => d.date === activeDate) ?? availableDays[0]!;

  return (
    <div>
      <div className="flex gap-2 overflow-x-auto pb-2">
        {availableDays.slice(0, 21).map((day) => {
          const label = dayLabel(day.date);
          const isActive = day.date === active.date;
          return (
            <button
              key={day.date}
              type="button"
              onClick={() => setActiveDate(day.date)}
              className={`flex w-[64px] shrink-0 flex-col items-center rounded-md border py-2 ${
                isActive
                  ? "border-gold-500 bg-gold-50 font-semibold text-ink"
                  : "border-line bg-surface text-ink-2"
              }`}
            >
              <span className="text-[10.5px] uppercase tracking-wide">{label.weekday}</span>
              <span className="font-serif text-[16px] leading-tight text-ink">{label.day}</span>
              <span className="text-[10.5px] text-mut">{label.month}</span>
            </button>
          );
        })}
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {active.slots.map((slot) => {
          const isSelected = selected === slot;
          return (
            <button
              key={slot}
              type="button"
              onClick={() => onSelect(slot)}
              className={`rounded-full border px-4 py-2 text-[13.5px] font-medium ${
                isSelected
                  ? "border-gold-500 bg-gold-50 text-ink"
                  : "border-line-2 bg-surface-2 text-ink-2 hover:border-gold-500"
              }`}
            >
              {slotLabel(slot)}
            </button>
          );
        })}
      </div>
      {selected ? (
        <p className="mt-3 text-[12.5px] text-mut">
          Selected:{" "}
          {new Date(selected).toLocaleString("en-GB", {
            dateStyle: "full",
            timeStyle: "short",
            timeZone: "UTC",
          })}{" "}
          (UTC)
        </p>
      ) : (
        <p className="mt-3 text-[12.5px] text-mut">Pick a date, then a time slot.</p>
      )}
    </div>
  );
}
