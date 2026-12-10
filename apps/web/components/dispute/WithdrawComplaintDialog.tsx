"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Dialog } from "radix-ui";
import { TriangleAlert } from "lucide-react";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  disputeId: string;
  bookingId: string;
}

export function WithdrawComplaintDialog({ open, onOpenChange, disputeId, bookingId }: Props) {
  const router = useRouter();
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function handleWithdraw() {
    setPending(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/disputes/${disputeId}/withdraw`, { method: "POST" });
      const json = await res.json() as { ok: boolean; error?: { message: string } };
      if (!json.ok) {
        setError(json.error?.message ?? "Something went wrong. Please try again.");
        return;
      }
      onOpenChange(false);
      router.push(`/bookings/${encodeURIComponent(bookingId)}`);
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-leaf-950/55 backdrop-blur-xs" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[min(480px,94vw)] -translate-x-1/2 -translate-y-1/2 rounded-lg border border-line bg-surface p-6 shadow-modal outline-none">
          <Dialog.Title className="flex items-center gap-2.5 font-serif text-[1.2rem] font-semibold leading-tight text-ink">
            <TriangleAlert className="size-5 text-gold-600" aria-hidden="true" />
            Withdraw complaint?
          </Dialog.Title>
          <p className="mt-3 text-[13.5px] leading-[1.6] text-ink-2">
            Withdrawing your complaint will close the dispute. The protected payment will be held
            again and may still be released to the vendor. You can contact our support team if you
            have further concerns.
          </p>
          {error && <p className="mt-3 text-[13px] text-blush-d">{error}</p>}
          <div className="mt-5 flex justify-end gap-3">
            <Dialog.Close className="rounded-full border border-line-2 bg-surface-2 px-5 py-2.5 text-[13.5px] font-medium text-ink-2 active:scale-[0.97]">
              Keep complaint open
            </Dialog.Close>
            <button
              type="button"
              disabled={pending}
              onClick={handleWithdraw}
              className="rounded-full bg-danger px-5 py-2.5 text-[13.5px] font-semibold text-cream active:scale-[0.97] disabled:opacity-50"
            >
              {pending ? "Withdrawing…" : "Withdraw complaint"}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
