"use client";

import * as React from "react";
import { Dialog } from "radix-ui";
import { useRouter } from "next/navigation";
import { X, AlertCircle, RefreshCw } from "lucide-react";
import { extractApiError } from "@/components/admin/admin-fetch";

export interface AdminPaymentRow {
  id: string;
  bookingId: string | null;
  orderId: string | null;
  amountMinor: number;
  state: string;
  vendorName: string;
  autoReleaseAt?: string | null;
  createdAt: string; // ISO
  stripePaymentIntentId: string | null;
}

export interface AdminWebhookEvent {
  id: string;
  eventId: string;
  type: string;
  state: string;
  createdAt: string;
}

export interface ExceptionsSummary {
  stuckProcessingCount: number;
  paymentErrorCount: number;
  overdueAutoReleaseCount: number;
  stuckReleasableCount: number;
  missingTransferCount: number;
  transferDiscrepancyCount: number;
  failedWebhookCount: number;
  stuckWebhookCount: number;
  disputeSlaBreachCount: number;
  totalIssues: number;
  checkedAt: string;
}

interface Props {
  payments: AdminPaymentRow[];
  webhookEvents: AdminWebhookEvent[];
  exceptionsSummary?: ExceptionsSummary;
}

const GBP = new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" });

const PAYMENT_PILL: Record<string, string> = {
  held: "bg-butter text-butter-d",
  released: "bg-mint text-mint-d",
  refunded: "bg-sky text-sky-d",
  disputed: "bg-blush text-blush-d",
  processing: "bg-sky text-sky-d",
  requires_payment: "bg-surface-2 text-mut",
  refund_pending: "bg-sky text-sky-d",
  releasable: "bg-mint text-mint-d",
};

const WEBHOOK_PILL: Record<string, string> = {
  received: "bg-sky text-sky-d",
  processing: "bg-butter text-butter-d",
  processed: "bg-mint text-mint-d",
  failed: "bg-blush text-blush-d",
};

function ManualReleaseDialog({ paymentId }: { paymentId: string }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [note, setNote] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/admin/payments/${paymentId}/manual-release`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ note }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(extractApiError(data, "Request failed"));
      }
      setOpen(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <button className="rounded-full bg-mint px-3 py-1 text-[12.5px] font-medium text-mint-d hover:opacity-90">
          Release
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[240] bg-leaf-950/55 backdrop-blur-xs" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-[240] w-[min(460px,94vw)] -translate-x-1/2 -translate-y-1/2 rounded-lg border border-line bg-surface p-6 shadow-modal">
          <div className="mb-5 flex items-start justify-between">
            <Dialog.Title className="font-serif text-[1.1rem] font-semibold text-ink">
              Manually release payment
            </Dialog.Title>
            <Dialog.Close asChild>
              <button className="ml-4 rounded-md p-1 text-mut hover:text-ink" aria-label="Close">
                <X className="size-4" />
              </button>
            </Dialog.Close>
          </div>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-[12.5px] font-semibold text-ink-2">
                Audit note (required)
              </label>
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                rows={3}
                required
                placeholder="Explain why this payment is being manually released…"
                className="w-full rounded-md border border-line-2 bg-surface-2 px-3 py-2 text-[13.5px] text-ink focus:border-gold-500 focus:bg-surface focus:outline-none"
              />
            </div>
            {error && (
              <p className="rounded-md bg-blush px-3 py-2 text-[12.5px] text-blush-d">{error}</p>
            )}
            <div className="flex justify-end gap-2">
              <Dialog.Close asChild>
                <button
                  type="button"
                  className="rounded-full border border-line-2 bg-surface-2 px-4 py-2 text-[13px] font-medium text-ink-2 hover:bg-surface hover:text-ink"
                >
                  Cancel
                </button>
              </Dialog.Close>
              <button
                type="submit"
                disabled={loading || !note}
                className="rounded-full bg-mint px-4 py-2 text-[13px] font-medium text-mint-d disabled:opacity-50"
              >
                {loading ? "Releasing…" : "Release payment"}
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function ManualRefundDialog({ paymentId, amountMinor }: { paymentId: string; amountMinor: number }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [refundMinor, setRefundMinor] = React.useState(amountMinor);
  const [reason, setReason] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/admin/payments/${paymentId}/manual-refund`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refundMinor, reason }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(extractApiError(data, "Request failed"));
      }
      setOpen(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <button className="rounded-full bg-sky px-3 py-1 text-[12.5px] font-medium text-sky-d hover:opacity-90">
          Refund
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[240] bg-leaf-950/55 backdrop-blur-xs" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-[240] w-[min(460px,94vw)] -translate-x-1/2 -translate-y-1/2 rounded-lg border border-line bg-surface p-6 shadow-modal">
          <div className="mb-5 flex items-start justify-between">
            <Dialog.Title className="font-serif text-[1.1rem] font-semibold text-ink">
              Manually refund payment
            </Dialog.Title>
            <Dialog.Close asChild>
              <button className="ml-4 rounded-md p-1 text-mut hover:text-ink" aria-label="Close">
                <X className="size-4" />
              </button>
            </Dialog.Close>
          </div>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-[12.5px] font-semibold text-ink-2">
                Refund amount (pence)
              </label>
              <input
                type="number"
                min={1}
                max={amountMinor}
                value={refundMinor}
                onChange={(e) => setRefundMinor(Number(e.target.value))}
                className="w-full rounded-md border border-line-2 bg-surface-2 px-3 py-2 text-[13.5px] text-ink focus:border-gold-500 focus:bg-surface focus:outline-none"
              />
              <p className="mt-1 text-[12px] text-mut">
                Max: {GBP.format(amountMinor / 100)}
              </p>
            </div>
            <div>
              <label className="mb-1.5 block text-[12.5px] font-semibold text-ink-2">
                Reason
              </label>
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                rows={2}
                required
                className="w-full rounded-md border border-line-2 bg-surface-2 px-3 py-2 text-[13.5px] text-ink focus:border-gold-500 focus:bg-surface focus:outline-none"
              />
            </div>
            {error && (
              <p className="rounded-md bg-blush px-3 py-2 text-[12.5px] text-blush-d">{error}</p>
            )}
            <div className="flex justify-end gap-2">
              <Dialog.Close asChild>
                <button
                  type="button"
                  className="rounded-full border border-line-2 bg-surface-2 px-4 py-2 text-[13px] font-medium text-ink-2 hover:bg-surface hover:text-ink"
                >
                  Cancel
                </button>
              </Dialog.Close>
              <button
                type="submit"
                disabled={loading}
                className="rounded-full bg-sky px-4 py-2 text-[13px] font-medium text-sky-d disabled:opacity-50"
              >
                {loading ? "Refunding…" : "Issue refund"}
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

const PAYMENT_STATE_FILTERS = [
  "all",
  "held",
  "releasable",
  "released",
  "processing",
  "refund_pending",
  "refunded",
  "disputed",
] as const;

const WEBHOOK_STATE_FILTERS = ["all", "received", "processing", "processed", "failed"] as const;

const ONE_HOUR_MS = 60 * 60 * 1000;

export function AdminPaymentsClient({ payments, webhookEvents, exceptionsSummary }: Props) {
  const [tab, setTab] = React.useState<"payments" | "webhooks">("payments");
  const [stateFilter, setStateFilter] = React.useState<string>("all");
  const [webhookStateFilter, setWebhookStateFilter] = React.useState<string>("all");
  const nowMs = React.useSyncExternalStore(
    () => () => {},
    () => Math.floor(Date.now() / 60_000) * 60_000,
    () => null,
  );
  const [summary, setSummary] = React.useState<ExceptionsSummary | undefined>(exceptionsSummary);
  const [refreshing, setRefreshing] = React.useState(false);
  const [refreshError, setRefreshError] = React.useState<string | null>(null);

  async function handleRefreshReconciliation() {
    setRefreshing(true);
    setRefreshError(null);
    try {
      const res = await fetch("/api/v1/admin/reconciliation");
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        data?: ExceptionsSummary;
      };
      if (!res.ok || !json.ok || !json.data) {
        throw new Error(extractApiError(json, "Unable to refresh reconciliation status"));
      }
      setSummary({
        stuckProcessingCount: json.data.stuckProcessingCount,
        paymentErrorCount: json.data.paymentErrorCount,
        overdueAutoReleaseCount: json.data.overdueAutoReleaseCount,
        stuckReleasableCount: json.data.stuckReleasableCount,
        missingTransferCount: json.data.missingTransferCount,
        transferDiscrepancyCount: json.data.transferDiscrepancyCount,
        failedWebhookCount: json.data.failedWebhookCount,
        stuckWebhookCount: json.data.stuckWebhookCount,
        disputeSlaBreachCount: json.data.disputeSlaBreachCount,
        totalIssues: json.data.totalIssues,
        checkedAt: json.data.checkedAt,
      });
    } catch (err) {
      setRefreshError(err instanceof Error ? err.message : "Unable to refresh reconciliation status");
    } finally {
      setRefreshing(false);
    }
  }

  const filteredPayments =
    stateFilter === "all" ? payments : payments.filter((p) => p.state === stateFilter);
  const filteredWebhooks =
    webhookStateFilter === "all"
      ? webhookEvents
      : webhookEvents.filter((ev) => ev.state === webhookStateFilter);

  const hasExceptions = summary && summary.totalIssues > 0;

  return (
    <div>
      {/* Payout exceptions summary banner */}
      {hasExceptions && summary && (
        <div className="mb-5 flex items-start gap-3 rounded-lg border border-blush bg-blush/30 p-4">
          <AlertCircle className="mt-0.5 size-4.5 shrink-0 text-blush-d" strokeWidth={1.75} />
          <div className="flex-1">
            <div className="flex items-center justify-between gap-3">
              <p className="text-[13px] font-semibold text-blush-d">
                Payout exceptions detected ({summary.totalIssues})
              </p>
              <button
                type="button"
                onClick={handleRefreshReconciliation}
                disabled={refreshing}
                className="inline-flex items-center gap-1.5 rounded-full border border-blush-d/25 bg-surface px-3 py-1 text-[12px] font-medium text-blush-d hover:bg-surface-2 disabled:opacity-50"
              >
                <RefreshCw className={`size-3 ${refreshing ? "animate-spin" : ""}`} />
                {refreshing ? "Refreshing…" : "Refresh"}
              </button>
            </div>
            <ul className="mt-1.5 space-y-0.5 text-[12.5px] text-blush-d/90">
              {summary.stuckProcessingCount > 0 && (
                <li>
                  {summary.stuckProcessingCount} payment
                  {summary.stuckProcessingCount !== 1 ? "s" : ""} stuck in{" "}
                  <strong>processing</strong> for &gt;1 hour — Stripe webhook may be missing
                </li>
              )}
              {summary.paymentErrorCount > 0 && (
                <li>
                  {summary.paymentErrorCount} payment
                  {summary.paymentErrorCount !== 1 ? "s" : ""} in{" "}
                  <strong>error</strong> state
                </li>
              )}
              {summary.overdueAutoReleaseCount > 0 && (
                <li>
                  {summary.overdueAutoReleaseCount} payment
                  {summary.overdueAutoReleaseCount !== 1 ? "s" : ""} with overdue{" "}
                  <strong>auto-release timer</strong> (&gt;1 hour past scheduled release)
                </li>
              )}
              {summary.stuckReleasableCount > 0 && (
                <li>
                  {summary.stuckReleasableCount} payment
                  {summary.stuckReleasableCount !== 1 ? "s" : ""} stuck in{" "}
                  <strong>releasable</strong> past the release window
                </li>
              )}
              {summary.missingTransferCount > 0 && (
                <li>
                  {summary.missingTransferCount} <strong>released</strong> payment
                  {summary.missingTransferCount !== 1 ? "s" : ""} missing a Transfer record
                </li>
              )}
              {summary.transferDiscrepancyCount > 0 && (
                <li>
                  {summary.transferDiscrepancyCount} Stripe Transfer discrepanc
                  {summary.transferDiscrepancyCount !== 1 ? "ies" : "y"} detected
                </li>
              )}
              {summary.failedWebhookCount > 0 && (
                <li>
                  {summary.failedWebhookCount} Stripe webhook event
                  {summary.failedWebhookCount !== 1 ? "s" : ""} in{" "}
                  <strong>failed</strong> state
                </li>
              )}
              {summary.stuckWebhookCount > 0 && (
                <li>
                  {summary.stuckWebhookCount} Stripe webhook event
                  {summary.stuckWebhookCount !== 1 ? "s" : ""} stuck in{" "}
                  <strong>processing</strong> for &gt;1 hour
                </li>
              )}
              {summary.disputeSlaBreachCount > 0 && (
                <li>
                  {summary.disputeSlaBreachCount} unresolved dispute
                  {summary.disputeSlaBreachCount !== 1 ? "s" : ""} past the{" "}
                  <strong>48-hour SLA</strong>
                </li>
              )}
            </ul>
            {refreshError && (
              <p className="mt-2 text-[12px] font-medium text-blush-d">{refreshError}</p>
            )}
            <p className="mt-2 text-[11.5px] text-blush-d/70">
              Last checked:{" "}
              <span suppressHydrationWarning>
                {new Date(summary.checkedAt).toLocaleString("en-GB", {
                  timeZone: "Europe/London",
                })}
              </span>
              . Use the Payments tab below to investigate and manually release or refund affected
              payments. The reconciliation job runs every 4 hours.
            </p>
          </div>
        </div>
      )}
      {summary && summary.totalIssues === 0 && (
        <div className="mb-5 flex flex-wrap items-center gap-2.5 rounded-lg border border-mint bg-mint/30 px-4 py-3 text-[13px] text-mint-d">
          <span className="size-2 shrink-0 rounded-full bg-mint-d" />
          <span>All payments healthy — no payout exceptions detected.</span>
          <div className="ml-auto flex items-center gap-3">
            {refreshError && <span className="text-[12px] text-blush-d">{refreshError}</span>}
            <span className="text-[11.5px] text-mint-d/70" suppressHydrationWarning>
              {new Date(summary.checkedAt).toLocaleString("en-GB", {
                timeZone: "Europe/London",
              })}
            </span>
            <button
              type="button"
              onClick={handleRefreshReconciliation}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 rounded-full border border-mint-d/25 bg-surface px-3 py-1 text-[12px] font-medium text-mint-d hover:bg-surface-2 disabled:opacity-50"
            >
              <RefreshCw className={`size-3 ${refreshing ? "animate-spin" : ""}`} />
              {refreshing ? "Refreshing…" : "Refresh"}
            </button>
          </div>
        </div>
      )}
      {/* Tab switcher */}
      <div className="mb-5 flex items-center gap-1 w-fit rounded-full border border-line bg-surface p-1">
        {(["payments", "webhooks"] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`rounded-full px-4 py-1.5 text-[13px] font-medium transition-colors ${
              tab === t ? "bg-leaf-900 text-cream" : "text-ink-2 hover:bg-surface-2"
            }`}
          >
            {t === "payments" ? `Payments (${payments.length})` : `Webhook events (${webhookEvents.length})`}
          </button>
        ))}
      </div>

      {tab === "payments" && (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-1 rounded-full border border-line bg-surface p-1 w-fit">
            {PAYMENT_STATE_FILTERS.map((s) => (
              <button
                key={s}
                onClick={() => setStateFilter(s)}
                className={`whitespace-nowrap rounded-full px-3 py-1 text-[12px] font-medium capitalize transition-colors ${
                  stateFilter === s ? "bg-leaf-900 text-cream" : "text-ink-2 hover:bg-surface-2"
                }`}
              >
                {s === "all" ? "All" : s.replace(/_/g, " ")}
              </button>
            ))}
          </div>

          {filteredPayments.length === 0 ? (
            <div className="rounded-lg border border-dashed border-line bg-surface py-16 text-center shadow-soft">
              <p className="font-serif text-[1.1rem] font-semibold text-ink">No payments found</p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-line bg-surface shadow-soft">
              <table className="w-full text-[13px]">
                <thead>
                  <tr className="bg-leaf-900">
                    {["Payment ID", "Vendor", "Amount", "State", "Stripe PI", "Date", "Actions"].map((h) => (
                      <th
                        key={h}
                        className="px-3 py-3 text-left text-[11px] font-bold uppercase tracking-[0.08em] text-gold-300"
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filteredPayments.map((p, i) => {
                    const isStuckProcessing =
                      p.state === "processing" &&
                      nowMs !== null &&
                      nowMs - new Date(p.createdAt).getTime() > ONE_HOUR_MS;
                    const isHeldWithoutSchedule =
                      p.state === "held" && (p.autoReleaseAt === null || p.autoReleaseAt === undefined);
                    const needsInvestigation = isStuckProcessing || isHeldWithoutSchedule;
                    return (
                    <tr
                      key={p.id}
                      className={`border-b border-line last:border-0 ${i % 2 === 1 ? "bg-surface-2" : "bg-surface"}`}
                    >
                      <td className="px-3 py-2.5">
                        <span className="text-[12px] text-ink-2">{p.id.slice(0, 8)}…</span>
                      </td>
                      <td className="px-3 py-2.5 text-ink-2">{p.vendorName}</td>
                      <td className="px-3 py-2.5 tabular-nums text-ink">
                        {GBP.format(p.amountMinor / 100)}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold capitalize ${PAYMENT_PILL[p.state] ?? "bg-surface-2 text-mut"}`}
                          >
                            {p.state.replace(/_/g, " ")}
                          </span>
                          {needsInvestigation && (
                            <span className="rounded-full bg-blush px-2 py-0.5 text-[10.5px] font-bold text-blush-d">
                              Investigate
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        {p.stripePaymentIntentId ? (
                          <span className="text-[11.5px] text-ink-2">
                            {p.stripePaymentIntentId.slice(0, 12)}…
                          </span>
                        ) : (
                          <span className="text-mut">—</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-mut" suppressHydrationWarning>
                        {new Date(p.createdAt).toLocaleDateString("en-GB", {
                          timeZone: "Europe/London",
                        })}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-1.5">
                          {(p.state === "held" || p.state === "releasable") && (
                            <ManualReleaseDialog paymentId={p.id} />
                          )}
                          {(p.state === "held" || p.state === "releasable" || p.state === "disputed") && (
                            <ManualRefundDialog paymentId={p.id} amountMinor={p.amountMinor} />
                          )}
                        </div>
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {tab === "webhooks" && (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-1 rounded-full border border-line bg-surface p-1 w-fit">
            {WEBHOOK_STATE_FILTERS.map((s) => (
              <button
                key={s}
                onClick={() => setWebhookStateFilter(s)}
                className={`whitespace-nowrap rounded-full px-3 py-1 text-[12px] font-medium capitalize transition-colors ${
                  webhookStateFilter === s ? "bg-leaf-900 text-cream" : "text-ink-2 hover:bg-surface-2"
                }`}
              >
                {s === "all" ? "All" : s}
              </button>
            ))}
          </div>

          {filteredWebhooks.length === 0 ? (
            <div className="rounded-lg border border-dashed border-line bg-surface py-16 text-center shadow-soft">
              <p className="font-serif text-[1.1rem] font-semibold text-ink">No webhook events</p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-line bg-surface shadow-soft">
              <table className="w-full text-[13px]">
                <thead>
                  <tr className="bg-leaf-900">
                    {["Event ID", "Type", "State", "Date"].map((h) => (
                      <th
                        key={h}
                        className="px-3 py-3 text-left text-[11px] font-bold uppercase tracking-[0.08em] text-gold-300"
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filteredWebhooks.map((ev, i) => (
                    <tr
                      key={ev.id}
                      className={`border-b border-line last:border-0 ${i % 2 === 1 ? "bg-surface-2" : "bg-surface"}`}
                    >
                      <td className="px-3 py-2.5">
                        <span className="text-[11.5px] text-ink-2">
                          {ev.eventId.slice(0, 16)}…
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-ink-2">{ev.type}</td>
                      <td className="px-3 py-2.5">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold capitalize ${WEBHOOK_PILL[ev.state] ?? "bg-surface-2 text-mut"}`}
                        >
                          {ev.state}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-mut" suppressHydrationWarning>
                        {new Date(ev.createdAt).toLocaleString("en-GB", {
                          timeZone: "Europe/London",
                        })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
