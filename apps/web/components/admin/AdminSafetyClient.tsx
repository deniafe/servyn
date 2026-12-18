"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { toast } from "@/lib/toast";
import type { SafeguardingReportDto } from "@servyn/shared";

const STATE_LABELS: Record<SafeguardingReportDto["state"], string> = {
  open: "Open",
  under_review: "Under review",
  resolved: "Resolved",
  closed: "Closed",
};

const STATE_CLASSES: Record<SafeguardingReportDto["state"], string> = {
  open: "bg-blush text-blush-d",
  under_review: "bg-gold-50 text-butter-d",
  resolved: "bg-leaf-50 text-leaf-800",
  closed: "bg-surface-2 text-mut",
};

function formatTimestamp(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

interface AdminSafetyClientProps {
  reports: SafeguardingReportDto[];
  activeStateLabel?: string;
}

export function AdminSafetyClient({ reports, activeStateLabel }: AdminSafetyClientProps) {
  const router = useRouter();
  const [selected, setSelected] = React.useState<SafeguardingReportDto | null>(null);
  const [pendingId, setPendingId] = React.useState<string | null>(null);

  async function handleTransition(
    reportId: string,
    targetState: "under_review" | "resolved" | "closed",
  ) {
    setPendingId(reportId);
    try {
      const res = await fetch(
        `/api/v1/admin/safeguarding-reports/${encodeURIComponent(reportId)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ state: targetState }),
        },
      );
      const json = (await res.json()) as {
        ok: boolean;
        data?: SafeguardingReportDto;
        error?: { message: string };
      };
      if (!res.ok || !json.ok) {
        toast.error(json.error?.message ?? "Could not update safeguarding report state.");
        return;
      }
      toast.success(`Report marked ${STATE_LABELS[targetState].toLowerCase()}`);
      if (selected?.id === reportId && json.data) {
        setSelected(json.data);
      }
      router.refresh();
    } catch {
      toast.error("Network error while updating report state.");
    } finally {
      setPendingId(null);
    }
  }

  if (reports.length === 0) {
    return (
      <div className="rounded-lg border border-line bg-surface p-8 text-center">
        <p className="text-[14px] text-mut">
          No safeguarding reports
          {activeStateLabel ? ` with state "${activeStateLabel}"` : ""}.
        </p>
      </div>
    );
  }

  return (
    <>
      <div className="space-y-3">
        {reports.map((report) => {
          const isBusy = pendingId === report.id;
          return (
            <div
              key={report.id}
              className="rounded-lg border border-line bg-surface p-5 shadow-soft"
            >
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold ${STATE_CLASSES[report.state]}`}
                >
                  {STATE_LABELS[report.state]}
                </span>
                <span className="text-[12px] text-mut tabular-nums">
                  {formatTimestamp(report.createdAt)}
                </span>
              </div>

              <div className="mb-2 flex flex-wrap gap-4 text-[12px] text-mut">
                <span>
                  Booking:{" "}
                  <span className="font-medium text-ink-2">
                    {report.bookingId ?? "No booking linked"}
                  </span>
                </span>
                <span>
                  Reporter: <span className="font-medium text-ink-2">{report.reporterId}</span>
                </span>
              </div>

              <p className="mb-3 line-clamp-3 text-[13.5px] leading-[1.6] text-ink-2">
                {report.description}
              </p>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelected(report)}
                  className="rounded-full border border-line-2 bg-surface-2 px-4 py-1.5 text-[12.5px] font-medium text-ink-2 hover:border-leaf-500 active:scale-[0.97]"
                >
                  View details
                </button>

                {report.state === "open" && (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleTransition(report.id, "under_review")}
                    className="rounded-full bg-leaf-800 px-4 py-1.5 text-[12.5px] font-semibold text-cream hover:bg-leaf-700 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {isBusy ? "Updating…" : "Mark under review"}
                  </button>
                )}

                {report.state === "under_review" && (
                  <>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleTransition(report.id, "resolved")}
                      className="rounded-full bg-leaf-800 px-4 py-1.5 text-[12.5px] font-semibold text-cream hover:bg-leaf-700 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {isBusy ? "Updating…" : "Mark resolved"}
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleTransition(report.id, "closed")}
                      className="rounded-full border border-line-2 bg-surface-2 px-4 py-1.5 text-[12.5px] font-semibold text-ink-2 hover:border-leaf-500 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Close
                    </button>
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <Dialog open={selected !== null} onOpenChange={(open) => !open && setSelected(null)}>
        <DialogContent className="max-w-[560px]">
          {selected && (
            <>
              <DialogHeader>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold ${STATE_CLASSES[selected.state]}`}
                  >
                    {STATE_LABELS[selected.state]}
                  </span>
                  <span className="text-[12px] text-mut tabular-nums">
                    {formatTimestamp(selected.createdAt)}
                  </span>
                </div>
                <DialogTitle className="font-serif text-[1.2rem]">
                  Safeguarding report
                </DialogTitle>
                <DialogDescription className="text-[12.5px] text-mut">
                  {selected.bookingId ? `Booking ${selected.bookingId}` : "No booking linked"} · Reporter{" "}
                  {selected.reporterId}
                </DialogDescription>
              </DialogHeader>

              <div className="max-h-[50vh] overflow-y-auto rounded-md border border-line-2 bg-surface-2 p-4 text-[13.5px] leading-[1.65] whitespace-pre-wrap text-ink-2">
                {selected.description}
              </div>

              <DialogFooter className="mt-2 flex-wrap gap-2">
                {selected.state === "open" && (
                  <button
                    type="button"
                    disabled={pendingId === selected.id}
                    onClick={() => handleTransition(selected.id, "under_review")}
                    className="rounded-full bg-leaf-800 px-4 py-2 text-[13px] font-semibold text-cream hover:bg-leaf-700 disabled:opacity-50"
                  >
                    Mark under review
                  </button>
                )}
                {selected.state === "under_review" && (
                  <>
                    <button
                      type="button"
                      disabled={pendingId === selected.id}
                      onClick={() => handleTransition(selected.id, "resolved")}
                      className="rounded-full bg-leaf-800 px-4 py-2 text-[13px] font-semibold text-cream hover:bg-leaf-700 disabled:opacity-50"
                    >
                      Mark resolved
                    </button>
                    <button
                      type="button"
                      disabled={pendingId === selected.id}
                      onClick={() => handleTransition(selected.id, "closed")}
                      className="rounded-full border border-line-2 bg-surface-2 px-4 py-2 text-[13px] font-semibold text-ink-2 hover:border-leaf-500 disabled:opacity-50"
                    >
                      Close
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="rounded-full border border-line-2 bg-surface-2 px-4 py-2 text-[13px] font-medium text-ink-2 hover:border-leaf-500"
                >
                  Done
                </button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
