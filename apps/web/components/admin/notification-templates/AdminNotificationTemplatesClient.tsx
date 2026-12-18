"use client";

import * as React from "react";
import { Dialog } from "radix-ui";
import { ChevronDown, ChevronRight, Eye, X } from "lucide-react";
import { extractApiError } from "@/components/admin/admin-fetch";

export interface SendLogRow {
  id: string;
  userId: string;
  channel: string;
  type: string;
  createdAt: string; // ISO
}

export interface TemplateInfo {
  id: string;
  description: string;
  channels: string[];
  sendCount: number;
  deliveredCount: number;
  failedCount: number;
  deliveryRatePct: number | null;
  recentLogs: SendLogRow[];
}

export interface DeliverySummary {
  totalSent: number;
  totalDelivered: number;
  totalFailed: number;
  overallDeliveryRatePct: number | null;
}

interface Props {
  templates: TemplateInfo[];
  deliverySummary?: DeliverySummary;
}

function deliveryRatePillClass(ratePct: number): string {
  if (ratePct >= 95) return "bg-mint text-mint-d";
  if (ratePct >= 80) return "bg-butter text-butter-d";
  return "bg-blush text-blush-d";
}

const CHANNEL_PILL: Record<string, string> = {
  email: "bg-sky text-sky-d",
  sms: "bg-butter text-butter-d",
  push: "bg-mint text-mint-d",
  in_app: "bg-leaf-100 text-leaf-700",
};

function PreviewDialog({ templateId }: { templateId: string }) {
  const [open, setOpen] = React.useState(false);
  const [html, setHtml] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function handleOpen() {
    setOpen(true);
    if (html) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/v1/admin/notification-templates/${encodeURIComponent(templateId)}/preview`,
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(extractApiError(data, "Failed to load preview"));
      }
      const rendered = (data as { data?: { html?: string; text?: string } }).data?.html;
      if (!rendered) {
        throw new Error("Preview returned empty HTML");
      }
      setHtml(rendered);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load preview");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <button
          type="button"
          onClick={handleOpen}
          className="inline-flex items-center gap-1.5 rounded-full border border-line-2 bg-surface-2 px-3 py-1 text-[12.5px] font-medium text-ink-2 hover:bg-surface hover:text-ink"
        >
          <Eye className="size-3.5" strokeWidth={1.75} />
          Preview
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-240 bg-leaf-950/55 backdrop-blur-xs" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-240 w-[min(700px,94vw)] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-lg border border-line bg-surface shadow-modal">
          <div className="flex items-start justify-between border-b border-line p-5">
            <Dialog.Title className="font-serif text-[1.05rem] font-semibold text-ink">
              Template: <span className="text-[0.95rem]">{templateId}</span>
            </Dialog.Title>
            <Dialog.Close asChild>
              <button className="ml-4 rounded-md p-1 text-mut hover:text-ink" aria-label="Close">
                <X className="size-4" />
              </button>
            </Dialog.Close>
          </div>
          <div className="p-5">
            {loading && <p className="text-[13.5px] text-mut">Loading preview…</p>}
            {error && (
              <p className="rounded-md bg-blush px-3 py-2 text-[12.5px] text-blush-d">{error}</p>
            )}
            {html && !loading && (
              <iframe
                srcDoc={html}
                sandbox=""
                title={`Preview of ${templateId}`}
                className="h-[420px] w-full rounded-md border border-line bg-cream"
              />
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function AdminNotificationTemplatesClient({ templates, deliverySummary }: Props) {
  const [expandedId, setExpandedId] = React.useState<string | null>(null);

  return (
    <div className="space-y-5">
      {deliverySummary && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-lg border border-line bg-surface p-4 shadow-soft">
            <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-mut">
              Total sends
            </p>
            <p className="mt-1 font-serif text-[1.65rem] font-semibold tabular-nums text-ink">
              {deliverySummary.totalSent.toLocaleString("en-GB")}
            </p>
          </div>
          <div className="rounded-lg border border-line bg-surface p-4 shadow-soft">
            <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-mut">
              Delivery rate
            </p>
            <p className="mt-1 font-serif text-[1.65rem] font-semibold tabular-nums text-ink">
              {deliverySummary.overallDeliveryRatePct !== null
                ? `${deliverySummary.overallDeliveryRatePct}%`
                : "—"}
            </p>
          </div>
          <div className="rounded-lg border border-line bg-surface p-4 shadow-soft">
            <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-mut">
              Failed deliveries
            </p>
            <p className="mt-1 font-serif text-[1.65rem] font-semibold tabular-nums text-ink">
              {deliverySummary.totalFailed.toLocaleString("en-GB")}
            </p>
          </div>
        </div>
      )}

      <div className="overflow-x-auto rounded-lg border border-line bg-surface shadow-soft">
        <table className="w-full text-[13.5px]">
          <thead>
            <tr className="bg-leaf-900">
              {["Template ID", "Description", "Channels", "Send count", "Delivery rate", "Actions"].map((h) => (
                <th
                  key={h}
                  className="px-4 py-3 text-left text-[11px] font-bold uppercase tracking-[0.08em] text-gold-300"
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
        <tbody>
          {templates.map((t, i) => {
            const isExpanded = expandedId === t.id;
            return (
              <React.Fragment key={t.id}>
                <tr
                  className={`border-b border-line last:border-0 ${i % 2 === 1 ? "bg-surface-2" : "bg-surface"}`}
                >
                  <td className="px-4 py-2.5">
                    <span className="text-[12.5px] font-medium text-ink">{t.id}</span>
                  </td>
                  <td className="px-4 py-2.5 text-ink-2">{t.description}</td>
                  <td className="px-4 py-2.5">
                    <div className="flex flex-wrap gap-1">
                      {t.channels.map((ch) => (
                        <span
                          key={ch}
                          className={`rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize ${CHANNEL_PILL[ch] ?? "bg-surface-2 text-mut"}`}
                        >
                          {ch.replace(/_/g, " ")}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="px-4 py-2.5 tabular-nums text-ink-2">
                    {t.sendCount.toLocaleString("en-GB")}
                  </td>
                  <td className="px-4 py-2.5">
                    {t.deliveryRatePct !== null ? (
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold tabular-nums ${deliveryRatePillClass(t.deliveryRatePct)}`}
                      >
                        {t.deliveryRatePct}%
                      </span>
                    ) : (
                      <span className="text-[12px] text-mut">—</span>
                    )}
                  </td>
                  <td className="px-4 py-2.5">
                    <div className="flex items-center gap-2">
                      <PreviewDialog templateId={t.id} />
                      <button
                        type="button"
                        onClick={() => setExpandedId(isExpanded ? null : t.id)}
                        className="inline-flex items-center gap-1 rounded-full border border-line-2 bg-surface-2 px-3 py-1 text-[12px] font-medium text-ink-2 hover:bg-surface hover:text-ink"
                      >
                        {isExpanded ? (
                          <ChevronDown className="size-3" />
                        ) : (
                          <ChevronRight className="size-3" />
                        )}
                        Logs ({t.recentLogs.length})
                      </button>
                    </div>
                  </td>
                </tr>
                {isExpanded && (
                  <tr className={i % 2 === 1 ? "bg-surface-2" : "bg-surface"}>
                    <td colSpan={6} className="border-b border-line px-4 pb-4 pt-1">
                      {t.recentLogs.length === 0 ? (
                        <p className="rounded-md bg-cream px-3 py-2 text-[12.5px] text-mut">
                          No recent sends recorded for this template.
                        </p>
                      ) : (
                        <div className="rounded-md border border-line bg-cream p-3">
                          <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.08em] text-mut">
                            Last {t.recentLogs.length} sends
                          </p>
                          <div className="space-y-1 text-[12px]">
                            {t.recentLogs.map((log) => (
                              <div
                                key={log.id}
                                className="flex flex-wrap items-center justify-between gap-2 border-b border-line/60 py-1 last:border-0"
                              >
                                <span className="text-ink-2">
                                  User {log.userId.slice(0, 10)}… ·{" "}
                                  <span className="capitalize">{log.channel}</span>
                                </span>
                                <span className="text-mut" suppressHydrationWarning>
                                  {new Date(log.createdAt).toLocaleString("en-GB", {
                                    timeZone: "Europe/London",
                                  })}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </td>
                  </tr>
                )}
              </React.Fragment>
            );
          })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
