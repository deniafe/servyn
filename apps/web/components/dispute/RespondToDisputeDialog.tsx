"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Dialog } from "radix-ui";
import { MessageSquare } from "lucide-react";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  disputeId: string;
}

export function RespondToDisputeDialog({ open, onOpenChange, disputeId }: Props) {
  const router = useRouter();
  const [body, setBody] = React.useState("");
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [submitted, setSubmitted] = React.useState(false);

  function resetForm() {
    setBody("");
    setError(null);
    setSubmitted(false);
  }

  function handleOpenChange(val: boolean) {
    if (val) resetForm();
    onOpenChange(val);
  }

  async function handleSubmit() {
    const trimmed = body.trim();
    if (!trimmed) {
      setError("Please provide your response.");
      return;
    }
    setPending(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/disputes/${disputeId}/evidence`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ disputeId, kind: "text", body: trimmed }),
      });
      const json = await res.json() as { ok: boolean; error?: { message: string } };
      if (!json.ok) {
        setError(json.error?.message ?? "Something went wrong.");
        return;
      }
      setSubmitted(true);
      router.refresh();
      setTimeout(() => onOpenChange(false), 1200);
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={handleOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-leaf-950/55 backdrop-blur-xs" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[min(540px,94vw)] -translate-x-1/2 -translate-y-1/2 rounded-lg border border-line bg-surface p-6 shadow-modal outline-none">
          {submitted ? (
            <>
              <Dialog.Title className="font-serif text-[1.2rem] font-semibold text-ink">
                Response submitted
              </Dialog.Title>
              <p className="mt-2.5 text-[13.5px] text-ink-2">
                Your response has been submitted to our review team.
              </p>
            </>
          ) : (
            <>
              <Dialog.Title className="flex items-center gap-2.5 font-serif text-[1.2rem] font-semibold leading-tight text-ink">
                <MessageSquare className="size-5 text-leaf-600" aria-hidden="true" />
                Respond to dispute
              </Dialog.Title>
              <p className="mt-2.5 text-[13.5px] leading-[1.6] text-ink-2">
                Provide your account of what happened. Be factual and include any relevant details
                about the service you provided.
              </p>
              <label className="mt-4 block text-[12px] font-semibold uppercase tracking-wide text-mut">
                Your response
              </label>
              <textarea
                value={body}
                onChange={(e) => setBody(e.target.value)}
                rows={5}
                maxLength={5000}
                placeholder="Describe what happened from your perspective…"
                className="mt-1.5 w-full resize-none rounded-md border-[1.5px] border-line-2 bg-surface-2 px-3 py-2.5 text-[13.5px] leading-[1.6] text-ink outline-none focus:border-gold-500 focus:bg-surface"
              />
              {error && <p className="mt-2.5 text-[13px] text-blush-d">{error}</p>}
              <div className="mt-5 flex justify-end gap-3">
                <Dialog.Close className="rounded-full border border-line-2 bg-surface-2 px-5 py-2.5 text-[13.5px] font-medium text-ink-2 active:scale-[0.97]">
                  Cancel
                </Dialog.Close>
                <button
                  type="button"
                  disabled={pending}
                  onClick={handleSubmit}
                  className="rounded-full bg-leaf-800 px-5 py-2.5 text-[13.5px] font-semibold text-cream hover:bg-leaf-700 active:scale-[0.97] disabled:opacity-50"
                >
                  {pending ? "Submitting…" : "Submit response"}
                </button>
              </div>
            </>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
