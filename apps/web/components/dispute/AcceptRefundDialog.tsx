"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Dialog } from "radix-ui";
import { CheckCircle2 } from "lucide-react";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  disputeId: string;
  amountMinor: number;
}

function pence(minor: number): string {
  return `£${(minor / 100).toFixed(2)}`;
}

export function AcceptRefundDialog({ open, onOpenChange, disputeId, amountMinor }: Props) {
  const router = useRouter();
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [accepted, setAccepted] = React.useState(false);

  async function handleAccept() {
    setPending(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/vendor/disputes/${disputeId}/accept-refund`, {
        method: "POST",
      });
      const json = await res.json() as { ok: boolean; error?: { message: string } };
      if (!json.ok) {
        setError(json.error?.message ?? "Something went wrong.");
        return;
      }
      setAccepted(true);
      router.refresh();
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
          {accepted ? (
            <>
              <Dialog.Title className="flex items-center gap-2.5 font-serif text-[1.2rem] font-semibold text-ink">
                <CheckCircle2 className="size-5 text-leaf-600" aria-hidden="true" />
                Refund accepted
              </Dialog.Title>
              <p className="mt-2.5 text-[13.5px] text-ink-2">
                You have accepted the refund. The customer will receive {pence(amountMinor)} back to
                their original payment method within 5–10 business days.
              </p>
              <div className="mt-5 flex justify-end">
                <Dialog.Close className="rounded-full bg-leaf-800 px-5 py-2.5 text-[13.5px] font-semibold text-cream hover:bg-leaf-700 active:scale-[0.97]">
                  Close
                </Dialog.Close>
              </div>
            </>
          ) : (
            <>
              <Dialog.Title className="font-serif text-[1.2rem] font-semibold leading-tight text-ink">
                Accept refund to customer?
              </Dialog.Title>
              <p className="mt-3 text-[13.5px] leading-[1.6] text-ink-2">
                By accepting, you agree to a full refund of{" "}
                <span className="font-semibold text-ink">{pence(amountMinor)}</span> to the
                customer. No funds will be transferred to your account for this booking.
              </p>
              <p className="mt-2.5 text-[13.5px] text-ink-2">
                This action cannot be undone once confirmed.
              </p>
              {error && <p className="mt-3 text-[13px] text-blush-d">{error}</p>}
              <div className="mt-5 flex justify-end gap-3">
                <Dialog.Close className="rounded-full border border-line-2 bg-surface-2 px-5 py-2.5 text-[13.5px] font-medium text-ink-2 active:scale-[0.97]">
                  Keep dispute open
                </Dialog.Close>
                <button
                  type="button"
                  disabled={pending}
                  onClick={handleAccept}
                  className="rounded-full bg-danger px-5 py-2.5 text-[13.5px] font-semibold text-cream active:scale-[0.97] disabled:opacity-50"
                >
                  {pending ? "Accepting…" : "Accept refund"}
                </button>
              </div>
            </>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
