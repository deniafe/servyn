"use client";

import * as React from "react";
import { Dialog } from "radix-ui";
import { useRouter } from "next/navigation";
import { CheckCircle2, StickyNote, X } from "lucide-react";
import { extractApiError } from "@/components/admin/admin-fetch";

interface Props {
  vendorId: string;
  businessName: string;
  verificationStatus: string;
}

export function AdminVendorQuickActions({
  vendorId,
  businessName,
  verificationStatus,
}: Props) {
  const router = useRouter();
  const [approveOpen, setApproveOpen] = React.useState(false);
  const [noteOpen, setNoteOpen] = React.useState(false);
  const [note, setNote] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function handleApprove() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/admin/vendors/${vendorId}/approve`, {
        method: "PATCH",
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(extractApiError(data, "Failed to approve vendor"));
      }
      setApproveOpen(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  async function handleAddNote(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/admin/vendors/${vendorId}/notes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ note }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(extractApiError(data, "Failed to add note"));
      }
      setNoteOpen(false);
      setNote("");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      {verificationStatus !== "verified" && (
        <Dialog.Root open={approveOpen} onOpenChange={setApproveOpen}>
          <Dialog.Trigger asChild>
            <button
              type="button"
              className="inline-flex items-center gap-1.5 rounded-full bg-mint px-4 py-2 text-[13px] font-medium text-mint-d hover:opacity-90"
            >
              <CheckCircle2 className="size-3.5" aria-hidden />
              Approve vendor
            </button>
          </Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Overlay className="fixed inset-0 z-[240] bg-leaf-950/55 backdrop-blur-xs" />
            <Dialog.Content className="fixed left-1/2 top-1/2 z-[240] w-[min(440px,94vw)] -translate-x-1/2 -translate-y-1/2 rounded-lg border border-line bg-surface p-6 shadow-modal">
              <div className="mb-4 flex items-start justify-between">
                <div>
                  <Dialog.Title className="font-serif text-[1.1rem] font-semibold text-ink">
                    Approve {businessName}
                  </Dialog.Title>
                  <Dialog.Description className="mt-1 text-[13px] text-mut">
                    Mark this vendor&apos;s verification status as verified and log the action.
                  </Dialog.Description>
                </div>
                <Dialog.Close asChild>
                  <button className="ml-4 rounded-md p-1 text-mut hover:text-ink" aria-label="Close">
                    <X className="size-4" />
                  </button>
                </Dialog.Close>
              </div>
              {error && (
                <p className="mb-4 rounded-md bg-blush px-3 py-2 text-[12.5px] text-blush-d">
                  {error}
                </p>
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
                  type="button"
                  onClick={handleApprove}
                  disabled={loading}
                  className="rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-4 py-2 text-[13px] font-semibold text-gold-ink shadow-gold disabled:opacity-50"
                >
                  {loading ? "Approving…" : "Confirm approval"}
                </button>
              </div>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      )}

      <Dialog.Root open={noteOpen} onOpenChange={setNoteOpen}>
        <Dialog.Trigger asChild>
          <button
            type="button"
            className="inline-flex items-center gap-1.5 rounded-full border border-line-2 bg-surface-2 px-4 py-2 text-[13px] font-medium text-ink-2 hover:bg-surface hover:text-ink"
          >
            <StickyNote className="size-3.5" aria-hidden />
            Add note
          </button>
        </Dialog.Trigger>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-[240] bg-leaf-950/55 backdrop-blur-xs" />
          <Dialog.Content className="fixed left-1/2 top-1/2 z-[240] w-[min(460px,94vw)] -translate-x-1/2 -translate-y-1/2 rounded-lg border border-line bg-surface p-6 shadow-modal">
            <div className="mb-4 flex items-start justify-between">
              <div>
                <Dialog.Title className="font-serif text-[1.1rem] font-semibold text-ink">
                  Add internal note
                </Dialog.Title>
                <Dialog.Description className="mt-1 text-[13px] text-mut">
                  Recorded in the audit trail for {businessName}.
                </Dialog.Description>
              </div>
              <Dialog.Close asChild>
                <button className="ml-4 rounded-md p-1 text-mut hover:text-ink" aria-label="Close">
                  <X className="size-4" />
                </button>
              </Dialog.Close>
            </div>
            <form onSubmit={handleAddNote} className="space-y-4">
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                rows={3}
                required
                placeholder="Enter internal admin note…"
                className="w-full rounded-md border border-line-2 bg-surface-2 px-3 py-2 text-[13.5px] text-ink focus:border-gold-500 focus:bg-surface focus:outline-none"
              />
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
                  disabled={loading || !note.trim()}
                  className="rounded-full bg-leaf-900 px-4 py-2 text-[13px] font-medium text-cream hover:bg-leaf-800 disabled:opacity-50"
                >
                  {loading ? "Saving…" : "Save note"}
                </button>
              </div>
            </form>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}
