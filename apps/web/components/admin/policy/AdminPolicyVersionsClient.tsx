"use client";

import * as React from "react";
import { Dialog } from "radix-ui";
import { useRouter } from "next/navigation";
import { Plus, X, ChevronDown, ChevronUp } from "lucide-react";
import { z } from "zod/v4";
import { extractApiError } from "@/components/admin/admin-fetch";

const CancellationRuleSchema = z.object({
  vendorCancelPct: z.number().catch(100),
  customerMoreThan48hPct: z.number().catch(100),
  customer24to48hPct: z.number().catch(50),
  customerLess24hPct: z.number().catch(0),
});

const RefundRuleSchema = z.object({
  noShowRefundPct: z.number().catch(0),
});

export interface PolicyVersionRow {
  id: string;
  version: string;
  effectiveFrom: string; // ISO
  createdAt: string; // ISO
  requireReacceptance: boolean;
  cancellationRules: unknown;
  refundRules: unknown;
}

interface Props {
  versions: PolicyVersionRow[];
}

/** Determine status relative to today and the first version being "current". */
function getEffectiveStatus(
  version: PolicyVersionRow,
  isCurrent: boolean,
  now: Date,
): "current" | "upcoming" | "superseded" {
  const effectiveDate = new Date(version.effectiveFrom);
  if (isCurrent) return "current";
  if (effectiveDate > now) return "upcoming";
  return "superseded";
}

function StatusPill({ status }: { status: "current" | "upcoming" | "superseded" }) {
  if (status === "current") {
    return (
      <span className="rounded-full bg-mint px-2 py-0.5 text-[10.5px] font-semibold text-mint-d">
        Current
      </span>
    );
  }
  if (status === "upcoming") {
    return (
      <span className="rounded-full bg-sky px-2 py-0.5 text-[10.5px] font-semibold text-sky-d">
        Upcoming
      </span>
    );
  }
  return (
    <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[10.5px] font-semibold text-mut">
      Superseded
    </span>
  );
}

function RuleDetail({ cancellationRules, refundRules }: { cancellationRules: unknown; refundRules: unknown }) {
  const cr = CancellationRuleSchema.parse(cancellationRules ?? {});
  const rr = RefundRuleSchema.parse(refundRules ?? {});

  const rows: Array<{ label: string; value: string }> = [
    { label: "Vendor cancels — refund to customer", value: `${cr.vendorCancelPct}%` },
    { label: "Customer cancels >48h — refund", value: `${cr.customerMoreThan48hPct}%` },
    { label: "Customer cancels 24–48h — refund", value: `${cr.customer24to48hPct}%` },
    { label: "Customer cancels <24h — refund", value: `${cr.customerLess24hPct}%` },
    { label: "No-show — refund to customer", value: `${rr.noShowRefundPct}%` },
  ];

  return (
    <div className="border-t border-line bg-surface-2 px-4 py-3">
      <dl className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-1.5">
        {rows.map((r) => (
          <React.Fragment key={r.label}>
            <dt className="text-[12px] text-ink-2">{r.label}</dt>
            <dd className="text-right text-[12px] font-semibold text-ink">{r.value}</dd>
          </React.Fragment>
        ))}
      </dl>
    </div>
  );
}

function AddVersionDialog({ onSuccess }: { onSuccess: () => void }) {
  const [open, setOpen] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [form, setForm] = React.useState(() => ({
    vendorCancelPct: 100,
    customerMoreThan48hPct: 100,
    customer24to48hPct: 50,
    customerLess24hPct: 0,
    noShowRefundPct: 0,
    requireReacceptance: false,
    effectiveDate: "",
  }));

  const defaultEffectiveDate = React.useSyncExternalStore(
    () => () => {},
    () => new Date(Date.now() + 86400000).toISOString().slice(0, 10),
    () => "",
  );

  function handleChange(field: keyof typeof form, value: number | string | boolean) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/admin/policy-versions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cancellationRules: {
            vendorCancelPct: form.vendorCancelPct,
            customerMoreThan48hPct: form.customerMoreThan48hPct,
            customer24to48hPct: form.customer24to48hPct,
            customerLess24hPct: form.customerLess24hPct,
          },
          refundRules: {
            noShowRefundPct: form.noShowRefundPct,
          },
          requireReacceptance: form.requireReacceptance,
          effectiveDate: form.effectiveDate || defaultEffectiveDate,
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(extractApiError(data, "Request failed"));
      }
      setOpen(false);
      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  const fields: Array<{
    key: "vendorCancelPct" | "customerMoreThan48hPct" | "customer24to48hPct" | "customerLess24hPct" | "noShowRefundPct";
    label: string;
  }> = [
    { key: "vendorCancelPct", label: "Vendor cancels — refund % to customer" },
    { key: "customerMoreThan48hPct", label: "Customer cancels >48h — refund %" },
    { key: "customer24to48hPct", label: "Customer cancels 24–48h — refund %" },
    { key: "customerLess24hPct", label: "Customer cancels <24h — refund %" },
    { key: "noShowRefundPct", label: "No-show — refund % to customer" },
  ];

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <button className="inline-flex items-center gap-1.5 rounded-full bg-leaf-900 px-4 py-2 text-[13px] font-medium text-cream hover:bg-leaf-800">
          <Plus className="size-3.5" strokeWidth={2} />
          Add version
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[240] bg-leaf-950/55 backdrop-blur-xs" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-[240] w-[min(500px,94vw)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-lg border border-line bg-surface p-6 shadow-modal">
          <div className="mb-5 flex items-start justify-between">
            <div>
              <Dialog.Title className="font-serif text-[1.1rem] font-semibold text-ink">
                Add policy version
              </Dialog.Title>
              <Dialog.Description className="mt-0.5 text-[13px] text-mut">
                New policy version will apply from the effective date.
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <button className="ml-4 rounded-md p-1 text-mut hover:text-ink" aria-label="Close">
                <X className="size-4" />
              </button>
            </Dialog.Close>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {fields.map((f) => (
              <div key={f.key}>
                <label className="mb-1.5 block text-[12.5px] font-semibold text-ink-2">
                  {f.label}
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  step={1}
                  value={form[f.key]}
                  onChange={(e) => handleChange(f.key, Number(e.target.value))}
                  className="w-full rounded-md border border-line-2 bg-surface-2 px-3 py-2 text-[13.5px] text-ink focus:border-gold-500 focus:bg-surface focus:outline-none"
                />
              </div>
            ))}

            <div>
              <label className="mb-1.5 block text-[12.5px] font-semibold text-ink-2">
                Effective date
              </label>
              <input
                type="date"
                value={form.effectiveDate || defaultEffectiveDate}
                onChange={(e) => handleChange("effectiveDate", e.target.value)}
                className="w-full rounded-md border border-line-2 bg-surface-2 px-3 py-2 text-[13.5px] text-ink focus:border-gold-500 focus:bg-surface focus:outline-none"
              />
            </div>

            <label className="flex cursor-pointer items-center gap-2.5 rounded-md border border-line-2 bg-surface-2 px-3 py-2.5 text-[13px] text-ink-2">
              <input
                type="checkbox"
                checked={form.requireReacceptance}
                onChange={(e) => handleChange("requireReacceptance", e.target.checked)}
                className="size-4 accent-leaf-700"
              />
              <span>Require users to re-accept updated policy notice</span>
            </label>

            {error && (
              <p className="rounded-md bg-blush px-3 py-2 text-[12.5px] text-blush-d">
                {error}
              </p>
            )}

            <div className="flex justify-end gap-2 pt-1">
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
                className="rounded-full bg-leaf-900 px-4 py-2 text-[13px] font-medium text-cream hover:bg-leaf-800 disabled:opacity-50"
              >
                {loading ? "Creating…" : "Create version"}
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function AdminPolicyVersionsClient({ versions }: Props) {
  const router = useRouter();
  const [expandedId, setExpandedId] = React.useState<string | null>(null);
  const nowMs = React.useSyncExternalStore(
    () => () => {},
    () => Math.floor(Date.now() / 60_000) * 60_000,
    () => null,
  );

  // Sort versions descending by effectiveFrom to determine "current" = most recent past
  const sorted = [...versions].sort(
    (a, b) => new Date(b.effectiveFrom).getTime() - new Date(a.effectiveFrom).getTime(),
  );
  const now = nowMs !== null ? new Date(nowMs) : new Date(0);
  // "Current" = the most recent version whose effectiveFrom is not in the future
  const currentVersion = sorted.find((v) => new Date(v.effectiveFrom) <= now);

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <p className="text-[13px] text-mut">
          {versions.length === 0
            ? "No versions yet."
            : `${versions.length} version${versions.length !== 1 ? "s" : ""}`}
        </p>
        <AddVersionDialog onSuccess={() => router.refresh()} />
      </div>

      {versions.length === 0 ? (
        <div className="rounded-lg border border-dashed border-line bg-surface py-16 text-center shadow-soft">
          <p className="font-serif text-[1.1rem] font-semibold text-ink">No policy versions</p>
          <p className="mt-1 text-[13.5px] text-mut">
            Create the first policy version to define cancellation and fee rules.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-line bg-surface shadow-soft">
          <table className="w-full text-[13.5px]">
            <thead>
              <tr className="bg-leaf-900">
                {["Version", "Effective from", "Status", "Created"].map((h) => (
                  <th
                    key={h}
                    className="px-4 py-3 text-left text-[11px] font-bold uppercase tracking-[0.08em] text-gold-300"
                  >
                    {h}
                  </th>
                ))}
                <th className="px-4 py-3 text-right text-[11px] font-bold uppercase tracking-[0.08em] text-gold-300">
                  Details
                </th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((v, i) => {
                const isCurrent = v.id === currentVersion?.id;
                const status = getEffectiveStatus(v, isCurrent, now);
                const isExpanded = expandedId === v.id;

                return (
                  <React.Fragment key={v.id}>
                    <tr
                      className={`border-b border-line last:border-0 ${i % 2 === 1 ? "bg-surface-2" : "bg-surface"}`}
                    >
                      <td className="px-4 py-2.5">
                        <span className="text-[12.5px] font-medium text-ink">{v.version}</span>
                        {v.requireReacceptance && (
                          <span className="ml-2 rounded-full bg-gold-100 px-2 py-0.5 text-[10.5px] font-semibold text-butter-d">
                            Re-acceptance required
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-ink-2" suppressHydrationWarning>
                        {new Date(v.effectiveFrom).toLocaleDateString("en-GB", {
                          timeZone: "Europe/London",
                        })}
                      </td>
                      <td className="px-4 py-2.5">
                        <StatusPill status={status} />
                      </td>
                      <td className="px-4 py-2.5 text-mut" suppressHydrationWarning>
                        {new Date(v.createdAt).toLocaleDateString("en-GB", {
                          timeZone: "Europe/London",
                        })}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => setExpandedId(isExpanded ? null : v.id)}
                          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[12px] font-medium text-mut hover:bg-surface-2 hover:text-ink"
                          aria-expanded={isExpanded}
                        >
                          {isExpanded ? (
                            <>
                              Hide <ChevronUp className="size-3.5" />
                            </>
                          ) : (
                            <>
                              Show rules <ChevronDown className="size-3.5" />
                            </>
                          )}
                        </button>
                      </td>
                    </tr>
                    {isExpanded && (
                      <tr className={i % 2 === 1 ? "bg-surface-2" : "bg-surface"}>
                        <td colSpan={5} className="p-0">
                          <RuleDetail
                            cancellationRules={v.cancellationRules}
                            refundRules={v.refundRules}
                          />
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
