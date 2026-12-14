"use client";

import * as React from "react";
import { Dialog } from "radix-ui";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import { extractApiError } from "@/components/admin/admin-fetch";

interface Props {
  vendorId: string;
  businessName: string;
  isSuspended: boolean;
}

const SUSPEND_REASONS = [
  { value: "prohibited_content", label: "Prohibited content" },
  { value: "policy_violation", label: "Policy violation" },
  { value: "payment_issue", label: "Payment issue" },
  { value: "other", label: "Other" },
];

export function AdminSuspendVendorDialog({ vendorId, businessName, isSuspended }: Props) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [reason, setReason] = React.useState("policy_violation");
  const [note, setNote] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const endpoint = isSuspended
        ? `/api/v1/admin/vendors/${vendorId}/reinstate`
        : `/api/v1/admin/vendors/${vendorId}/suspend`;
      const body = isSuspended ? undefined : JSON.stringify({ reason, note });
      const res = await fetch(endpoint, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body,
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

  const triggerLabel = isSuspended ? "Reinstate vendor" : "Suspend vendor";
  const triggerClass = isSuspended
    ? "rounded-full border border-line-2 bg-surface-2 px-4 py-2 text-[13px] font-medium text-ink-2 hover:bg-surface hover:text-ink"
    : "rounded-full bg-blush px-4 py-2 text-[13px] font-medium text-blush-d hover:opacity-90";

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <button className={triggerClass}>{triggerLabel}</button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[240] bg-leaf-950/55 backdrop-blur-xs" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-[240] w-[min(480px,94vw)] -translate-x-1/2 -translate-y-1/2 rounded-lg border border-line bg-surface p-6 shadow-modal">
          <div className="mb-5 flex items-start justify-between">
            <div>
              <Dialog.Title className="font-serif text-[1.1rem] font-semibold text-ink">
                {triggerLabel}
              </Dialog.Title>
              <Dialog.Description className="mt-0.5 text-[13px] text-mut">
                {isSuspended
                  ? `This will reinstate ${businessName} and restore their access.`
                  : `This will suspend ${businessName} and restrict their access.`}
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <button className="ml-4 rounded-md p-1 text-mut hover:text-ink" aria-label="Close">
                <X className="size-4" />
              </button>
            </Dialog.Close>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {!isSuspended && (
              <>
                <div>
                  <label className="mb-1.5 block text-[12.5px] font-semibold text-ink-2">
                    Reason
                  </label>
                  <select
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    className="w-full rounded-md border border-line-2 bg-surface-2 px-3 py-2 text-[13.5px] text-ink focus:border-gold-500 focus:bg-surface focus:outline-none"
                  >
                    {SUSPEND_REASONS.map((r) => (
                      <option key={r.value} value={r.value}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1.5 block text-[12.5px] font-semibold text-ink-2">
                    Note (internal)
                  </label>
                  <textarea
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    rows={3}
                    placeholder="Add an internal note for the audit log…"
                    className="w-full rounded-md border border-line-2 bg-surface-2 px-3 py-2 text-[13.5px] text-ink focus:border-gold-500 focus:bg-surface focus:outline-none"
                  />
                </div>
              </>
            )}

            {error && (
              <p className="rounded-md bg-blush px-3 py-2 text-[12.5px] text-blush-d">{error}</p>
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
                className={`rounded-full px-4 py-2 text-[13px] font-medium disabled:opacity-50 ${
                  isSuspended
                    ? "bg-leaf-800 text-cream hover:bg-leaf-700"
                    : "bg-blush text-blush-d hover:opacity-90"
                }`}
              >
                {loading ? "Saving…" : isSuspended ? "Reinstate" : "Suspend"}
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
