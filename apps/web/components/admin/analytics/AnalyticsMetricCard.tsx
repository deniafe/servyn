"use client";

import { Sparkline } from "./Sparkline";

interface AnalyticsMetricCardProps {
  label: string;
  value: string | number | null;
  subtext?: string;
  trend?: number | null; // signed percentage, e.g. +12 or -5
  sparkline?: number[];
  unconfiguredSource?: string; // e.g. "PostHog" — shows a "not configured" pill
  suffix?: string; // e.g. "%" or " hrs"
}

function formatValue(value: string | number | null, suffix?: string): string {
  if (value === null || value === undefined) return "—";
  if (typeof value === "string") {
    return suffix ? `${value}${suffix}` : value;
  }
  const formatted = new Intl.NumberFormat("en-GB").format(value);
  return suffix ? `${formatted}${suffix}` : formatted;
}

export function AnalyticsMetricCard({
  label,
  value,
  subtext,
  trend,
  sparkline,
  unconfiguredSource,
  suffix,
}: AnalyticsMetricCardProps) {
  const isPositiveTrend = trend !== null && trend !== undefined && trend >= 0;

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-5 shadow-soft">
      {/* Label row */}
      <div className="flex items-start justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-[0.1em] text-mut">
          {label}
        </span>
        {unconfiguredSource && (
          <span className="shrink-0 rounded-full bg-surface-2 px-2 py-0.5 text-[10px] font-medium text-mut">
            {unconfiguredSource} not configured
          </span>
        )}
      </div>

      {/* Value row */}
      <div className="flex items-end justify-between gap-2">
        <div>
          <p className="font-serif text-[2rem] font-semibold leading-none text-ink tabular-nums">
            {formatValue(value, suffix)}
          </p>
          {subtext && <p className="mt-1 text-[12px] text-mut">{subtext}</p>}
        </div>

        {sparkline && sparkline.length >= 2 && (
          <Sparkline
            values={sparkline}
            positive={isPositiveTrend}
            className="shrink-0 opacity-70"
          />
        )}
      </div>

      {/* Trend badge */}
      {trend !== null && trend !== undefined && (
        <div>
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
              isPositiveTrend
                ? "bg-mint text-mint-d"
                : "bg-blush text-blush-d"
            }`}
          >
            {isPositiveTrend ? "▲" : "▼"}
            {Math.abs(trend)}%
          </span>
        </div>
      )}
    </div>
  );
}
