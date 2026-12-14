"use client";

import * as React from "react";
import { Dialog } from "radix-ui";
import { useRouter } from "next/navigation";
import { ShieldAlert, UserCheck, X } from "lucide-react";
import { extractApiError } from "@/components/admin/admin-fetch";

interface Props {
  userId: string;
  email: string;
  isAdmin: boolean;
}

export function AdminImpersonateDialog({ userId, email, isAdmin }: Props) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  if (isAdmin) return null;

  async function handleStart() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/admin/users/${userId}/impersonate`, {
        method: "POST",
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(extractApiError(data, "Failed to start impersonation"));
      }
      setOpen(false);
      router.push("/dashboard");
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
        <button
          type="button"
          className="inline-flex items-center gap-1.5 rounded-full border border-gold-300 bg-gold-100 px-4 py-2 text-[13px] font-semibold text-butter-d hover:bg-gold-50"
        >
          <UserCheck className="size-3.5" aria-hidden />
          Start impersonation
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-240 bg-leaf-950/55 backdrop-blur-xs" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-240 w-[min(460px,94vw)] -translate-x-1/2 -translate-y-1/2 rounded-lg border border-line bg-surface p-6 shadow-modal">
          <div className="mb-4 flex items-start justify-between">
            <div className="flex items-start gap-3">
              <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-butter text-butter-d">
                <ShieldAlert className="size-4" aria-hidden />
              </span>
              <div>
                <Dialog.Title className="font-serif text-[1.1rem] font-semibold text-ink">
                  Impersonate {email}
                </Dialog.Title>
                <Dialog.Description className="mt-1 text-[13px] text-mut">
                  You will view Servyn as this customer for up to 60 minutes. Vendor, seller, and
                  admin routes remain blocked, and every request is recorded in the audit log.
                </Dialog.Description>
              </div>
            </div>
            <Dialog.Close asChild>
              <button className="ml-2 rounded-md p-1 text-mut hover:text-ink" aria-label="Close">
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
              onClick={handleStart}
              disabled={loading}
              className="rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-4 py-2 text-[13px] font-semibold text-gold-ink shadow-gold disabled:opacity-50"
            >
              {loading ? "Starting…" : "Start 60-min session"}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
