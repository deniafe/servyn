"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Dialog } from "radix-ui";
import { ShieldCheck } from "lucide-react";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  disputeId: string;
  amountMinor: number;
}

const REASON_CODES = [
  { value: "service_delivered", label: "Service was delivered as described" },
  { value: "no_evidence", label: "Insufficient evidence of issue" },
  { value: "partial_fault", label: "Partial fault on both sides" },
  { value: "service_not_delivered", label: "Service was not delivered" },
  { value: "quality_confirmed", label: "Quality issue confirmed" },
  { value: "vendor_accepted", label: "Vendor voluntarily accepted refund" },
  { value: "other", label: "Other (see admin note)" },
] as const;

function pence(minor: number): string {
  return `£${(minor / 100).toFixed(2)}`;
}

export function AdminResolveDialog({ open, onOpenChange, disputeId, amountMinor }: Props) {
  const router = useRouter();
  const [outcome, setOutcome] = React.useState<"vendor_favour" | "customer_favour" | "partial">("vendor_favour");
  const [refundMinorStr, setRefundMinorStr] = React.useState("");
  const [reasonCode, setReasonCode] = React.useState("service_delivered");
  const [adminNote, setAdminNote] = React.useState("");
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  function resetForm() {
    setOutcome("vendor_favour");
    setRefundMinorStr("");
    setReasonCode("service_delivered");
    setAdminNote("");
    setError(null);
  }

  function handleOpenChange(val: boolean) {
    if (val) resetForm();
    onOpenChange(val);
  }

  async function handleResolve() {
    if (outcome === "partial") {
      const val = parseInt(refundMinorStr, 10);
      if (!val || val < 1 || val > amountMinor) {
        setError(`Partial refund must be between £0.01 and ${pence(amountMinor)}.`);
        return;
      }
    }
    setPending(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/admin/disputes/${disputeId}/resolve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          outcome,
          refundMinor: outcome === "partial" ? parseInt(refundMinorStr, 10) : undefined,
          reasonCode,
          adminNote: adminNote.trim() || undefined,
        }),
      });
      const json = await res.json() as { ok: boolean; error?: { message: string } };
      if (!json.ok) {
        setError(json.error?.message ?? "Something went wrong.");
        return;
      }
      onOpenChange(false);
      router.refresh();
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={handleOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[240] bg-leaf-950/55 backdrop-blur-xs" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-[240] w-[min(560px,94vw)] -translate-x-1/2 -translate-y-1/2 rounded-lg border border-line bg-surface p-6 shadow-modal outline-none">
          <Dialog.Title className="flex items-center gap-2.5 font-serif text-[1.2rem] font-semibold leading-tight text-ink">
            <ShieldCheck className="size-5 text-leaf-600" aria-hidden="true" />
            Resolve dispute
          </Dialog.Title>
          <p className="mt-2 text-[13px] text-mut">Amount held: <span className="font-semibold text-ink">{pence(amountMinor)}</span></p>

          {/* Outcome */}
          <div className="mt-4 space-y-2">
            <p className="text-[12px] font-semibold uppercase tracking-wide text-mut">Outcome</p>
            {(["vendor_favour", "customer_favour", "partial"] as const).map((o) => (
              <label key={o} className={`flex cursor-pointer items-start gap-3 rounded-md border p-3.5 ${outcome === o ? "border-gold-500 bg-gold-50" : "border-line bg-surface"}`}>
                <input
                  type="radio"
                  name="outcome"
                  value={o}
                  checked={outcome === o}
                  onChange={() => setOutcome(o)}
                  className="mt-0.5 accent-leaf-700"
                />
                <div>
                  <p className="font-medium text-ink text-[13.5px]">
                    {o === "vendor_favour" && "Release to vendor (vendor\u2019s favour)"}
                    {o === "customer_favour" && `Full refund to customer \u2014 ${pence(amountMinor)}`}
                    {o === "partial" && "Partial refund (split)"}
                  </p>
                  {o === "vendor_favour" && (
                    <p className="text-[12.5px] text-mut">Protected payment released to vendor&apos;s Stripe account.</p>
                  )}
                  {o === "customer_favour" && (
                    <p className="text-[12.5px] text-mut">Full amount refunded to customer&apos;s payment method.</p>
                  )}
                  {o === "partial" && (
                    <p className="text-[12.5px] text-mut">Customer receives a partial refund; remainder released to vendor.</p>
                  )}
                </div>
              </label>
            ))}
          </div>

          {/* Partial amount */}
          {outcome === "partial" && (
            <div className="mt-3">
              <label className="block text-[12px] font-semibold uppercase tracking-wide text-mut">
                Refund amount to customer (pence, e.g. 2500 = £25.00)
              </label>
              <input
                type="number"
                min={1}
                max={amountMinor}
                value={refundMinorStr}
                onChange={(e) => setRefundMinorStr(e.target.value)}
                placeholder={`1 – ${amountMinor}`}
                className="mt-1.5 w-full rounded-md border-[1.5px] border-line-2 bg-surface-2 px-3 py-2 text-[13.5px] text-ink outline-none focus:border-gold-500 focus:bg-surface"
              />
              {refundMinorStr && !isNaN(parseInt(refundMinorStr)) && (
                <p className="mt-1 text-[12.5px] text-mut">
                  Refund: {pence(parseInt(refundMinorStr))} · Vendor release:{" "}
                  {pence(Math.max(0, amountMinor - parseInt(refundMinorStr)))}
                </p>
              )}
            </div>
          )}

          {/* Reason code */}
          <div className="mt-4">
            <label className="block text-[12px] font-semibold uppercase tracking-wide text-mut">
              Reason code
            </label>
            <select
              value={reasonCode}
              onChange={(e) => setReasonCode(e.target.value)}
              className="mt-1.5 w-full rounded-md border-[1.5px] border-line-2 bg-surface-2 px-3 py-2.5 text-[13.5px] text-ink outline-none focus:border-gold-500"
            >
              {REASON_CODES.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
          </div>

          {/* Admin note */}
          <div className="mt-3">
            <label className="block text-[12px] font-semibold uppercase tracking-wide text-mut">
              Admin note (internal, optional)
            </label>
            <textarea
              value={adminNote}
              onChange={(e) => setAdminNote(e.target.value)}
              rows={3}
              maxLength={2000}
              placeholder="Add context for the ops team…"
              className="mt-1.5 w-full resize-none rounded-md border-[1.5px] border-line-2 bg-surface-2 px-3 py-2 text-[13.5px] text-ink outline-none focus:border-gold-500 focus:bg-surface"
            />
          </div>

          {error && <p className="mt-3 text-[13px] text-blush-d">{error}</p>}

          <div className="mt-5 flex justify-end gap-3">
            <Dialog.Close className="rounded-full border border-line-2 bg-surface-2 px-5 py-2.5 text-[13.5px] font-medium text-ink-2 active:scale-[0.97]">
              Cancel
            </Dialog.Close>
            <button
              type="button"
              disabled={pending}
              onClick={handleResolve}
              className="rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-5 py-2.5 text-[13.5px] font-semibold text-gold-ink shadow-gold active:scale-[0.97] disabled:opacity-50"
            >
              {pending ? "Resolving…" : "Confirm resolution"}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
