"use client";

import * as React from "react";
import { Dialog } from "radix-ui";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import { extractApiError } from "@/components/admin/admin-fetch";
import { AdminDocumentViewerSheet } from "@/components/admin/verification/AdminDocumentViewerSheet";

interface Props {
  verificationId: string;
  kind: string;
  vendorId: string;
  currentState: string;
  objectKey: string | null;
}

type Action = "approve" | "reject" | "request_info";

function ActionDialog({
  verificationId,
  action,
  label,
  description,
  triggerClass,
  disabled,
}: {
  verificationId: string;
  action: Action;
  label: string;
  description: string;
  triggerClass: string;
  disabled?: boolean;
}) {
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
      const res = await fetch(`/api/v1/admin/verifications/${verificationId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, note }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(extractApiError(data, "Request failed"));
      }
      setOpen(false);
      setNote("");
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
        <button className={triggerClass} disabled={disabled}>
          {label}
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[240] bg-leaf-950/55 backdrop-blur-xs" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-[240] w-[min(460px,94vw)] -translate-x-1/2 -translate-y-1/2 rounded-lg border border-line bg-surface p-6 shadow-modal">
          <div className="mb-5 flex items-start justify-between">
            <div>
              <Dialog.Title className="font-serif text-[1.1rem] font-semibold text-ink">
                {label}
              </Dialog.Title>
              <Dialog.Description className="mt-0.5 text-[13px] text-mut">
                {description}
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <button className="ml-4 rounded-md p-1 text-mut hover:text-ink" aria-label="Close">
                <X className="size-4" />
              </button>
            </Dialog.Close>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {action !== "approve" && (
              <div>
                <label className="mb-1.5 block text-[12.5px] font-semibold text-ink-2">
                  Note {action === "reject" ? "(reason for rejection)" : "(message to vendor)"}
                </label>
                <textarea
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  rows={3}
                  required={action === "reject"}
                  placeholder={
                    action === "reject"
                      ? "Explain why this document is being rejected…"
                      : "Explain what additional information is needed…"
                  }
                  className="w-full rounded-md border border-line-2 bg-surface-2 px-3 py-2 text-[13.5px] text-ink focus:border-gold-500 focus:bg-surface focus:outline-none"
                />
              </div>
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
                  action === "approve"
                    ? "bg-linear-to-b from-grad-gold-1 to-grad-gold-2 text-gold-ink shadow-gold"
                    : action === "reject"
                      ? "bg-blush text-blush-d hover:opacity-90"
                      : "bg-leaf-800 text-cream hover:bg-leaf-700"
                }`}
              >
                {loading ? "Saving…" : "Confirm"}
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function AdminVerifyActionDialogs({
  verificationId,
  kind,
  currentState,
  objectKey,
}: Props) {
  return (
    <div className="flex items-center gap-1.5 flex-wrap">
      <AdminDocumentViewerSheet
        verificationId={verificationId}
        kind={kind}
        objectKey={objectKey}
      />
      <ActionDialog
        verificationId={verificationId}
        action="approve"
        label="Approve"
        description="Mark this verification as verified. The vendor's profile will be updated."
        triggerClass="rounded-full bg-mint px-3 py-1 text-[12.5px] font-medium text-mint-d hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed"
        disabled={currentState === "verified"}
      />
      <ActionDialog
        verificationId={verificationId}
        action="reject"
        label="Reject"
        description="Reject this document submission. A reason is required."
        triggerClass="rounded-full bg-blush px-3 py-1 text-[12.5px] font-medium text-blush-d hover:opacity-90"
      />
      <ActionDialog
        verificationId={verificationId}
        action="request_info"
        label="Request info"
        description="Ask the vendor for more information. They will receive a notification."
        triggerClass="rounded-full border border-line-2 bg-surface-2 px-3 py-1 text-[12.5px] font-medium text-ink-2 hover:bg-surface hover:text-ink"
      />
    </div>
  );
}
