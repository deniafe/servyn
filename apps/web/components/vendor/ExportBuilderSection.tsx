"use client";

import * as React from "react";
import { Download } from "lucide-react";
import { cn } from "@/lib/utils";
import { ExportStatusPoller } from "./ExportStatusPoller";

type ExportKind = "transactions" | "bookings" | "tax_summary";
type ExportFormat = "csv" | "pdf";

const KIND_OPTIONS: { key: ExportKind; label: string; desc: string }[] = [
  { key: "transactions", label: "Transactions", desc: "All payment transactions" },
  { key: "bookings", label: "Bookings", desc: "Booking records with earnings" },
  { key: "tax_summary", label: "Tax summary", desc: "Monthly earnings summary" },
];

const FORMAT_OPTIONS: { key: ExportFormat; label: string }[] = [
  { key: "csv", label: "CSV" },
  { key: "pdf", label: "PDF" },
];

interface Props {
  onExportCreated: () => void;
}

export function ExportBuilderSection({ onExportCreated }: Props) {
  const [today] = React.useState(() => new Date().toISOString().slice(0, 10));
  const [threeMonthsAgo] = React.useState(() =>
    new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
  );

  const [kind, setKind] = React.useState<ExportKind>("transactions");
  const [format, setFormat] = React.useState<ExportFormat>("csv");
  const [rangeFrom, setRangeFrom] = React.useState(threeMonthsAgo);
  const [rangeTo, setRangeTo] = React.useState(today);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [pendingJobId, setPendingJobId] = React.useState<string | null>(null);
  const [pendingFormat, setPendingFormat] = React.useState<ExportFormat>("csv");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/vendor/exports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, format, rangeFrom, rangeTo }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        data?: { exportJobId: string };
        error?: { message: string };
      };
      if (!data.ok) throw new Error(data.error?.message ?? "Failed to create export");
      setPendingJobId(data.data!.exportJobId);
      setPendingFormat(format);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  const handleComplete = React.useCallback(() => {
    onExportCreated();
  }, [onExportCreated]);

  const handleDismiss = React.useCallback(() => {
    setPendingJobId(null);
  }, []);

  const handleRetry = React.useCallback(() => {
    setPendingJobId(null);
  }, []);

  return (
    <div className="rounded-[18px] border border-line bg-surface p-6 shadow-soft">
      <h2 className="mb-1 font-serif text-[1.1rem] font-semibold text-ink">Export builder</h2>
      <p className="mb-5 text-[12.5px] text-mut">
        These are downloadable records you can share with your accountant.
      </p>

      {pendingJobId ? (
        <ExportStatusPoller
          exportJobId={pendingJobId}
          format={pendingFormat}
          onComplete={handleComplete}
          onRetry={handleRetry}
          onDismiss={handleDismiss}
        />
      ) : (
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5">
          {/* Kind selector */}
          <div>
            <label className="mb-2 block text-[12.5px] font-semibold text-ink-2">
              Export type
            </label>
            <div className="grid gap-2 sm:grid-cols-3">
              {KIND_OPTIONS.map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setKind(opt.key)}
                  className={cn(
                    "rounded-md border p-3 text-left transition-colors",
                    kind === opt.key
                      ? "border-gold-500 bg-gold-50"
                      : "border-line bg-surface-2 hover:border-gold-300",
                  )}
                >
                  <p className="text-[13px] font-semibold text-ink">{opt.label}</p>
                  <p className="text-[11.5px] text-mut">{opt.desc}</p>
                </button>
              ))}
            </div>
          </div>

          {/* Format selector */}
          <div>
            <label className="mb-2 block text-[12.5px] font-semibold text-ink-2">Format</label>
            <div className="flex gap-2">
              {FORMAT_OPTIONS.map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setFormat(opt.key)}
                  className={cn(
                    "rounded-md border px-4 py-2 text-[13px] font-semibold transition-colors",
                    format === opt.key
                      ? "border-gold-500 bg-gold-50 text-ink"
                      : "border-line bg-surface-2 text-ink-2 hover:border-gold-300",
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Date range */}
          <div>
            <label className="mb-2 block text-[12.5px] font-semibold text-ink-2">
              Date range
            </label>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-[11.5px] text-mut">From</label>
                <input
                  type="date"
                  value={rangeFrom}
                  max={rangeTo}
                  onChange={(e) => setRangeFrom(e.target.value)}
                  required
                  className="w-full rounded-sm border border-line-2 bg-surface-2 px-3 py-2.5 text-[14px] text-ink focus:border-gold-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11.5px] text-mut">To</label>
                <input
                  type="date"
                  value={rangeTo}
                  min={rangeFrom}
                  max={today}
                  onChange={(e) => setRangeTo(e.target.value)}
                  required
                  className="w-full rounded-sm border border-line-2 bg-surface-2 px-3 py-2.5 text-[14px] text-ink focus:border-gold-500 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {error && (
            <p className="rounded-md bg-blush px-3 py-2 text-[13px] font-semibold text-blush-d">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-5 py-2.5 text-[13px] font-semibold text-gold-ink shadow-gold hover:brightness-105 disabled:opacity-60"
          >
            <Download className="size-4" />
            {loading ? "Creating export…" : "Generate export"}
          </button>
        </form>
      )}
    </div>
  );
}
