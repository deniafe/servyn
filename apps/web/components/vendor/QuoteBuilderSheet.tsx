"use client";

import * as React from "react";
import { Dialog } from "radix-ui";
import { Plus, Trash2, X } from "lucide-react";
import { vendorQuoteAction } from "@/app/(vendor)/vendor/booking-actions";

export interface QuoteBuilderSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  quoteId: string;
  customerName: string;
  requestDescription: string;
}

interface LineItem {
  id: number;
  description: string;
  amountPounds: string;
}

export function QuoteBuilderSheet({
  open,
  onOpenChange,
  quoteId,
  customerName,
  requestDescription,
}: QuoteBuilderSheetProps) {
  const [lines, setLines] = React.useState<LineItem[]>([
    { id: 1, description: "", amountPounds: "" },
  ]);
  const [declineMode, setDeclineMode] = React.useState(false);
  const [declineReason, setDeclineReason] = React.useState("");
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const [prevOpen, setPrevOpen] = React.useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setLines([{ id: 1, description: "", amountPounds: "" }]);
      setDeclineMode(false);
      setDeclineReason("");
      setError(null);
    }
  }

  const totalPounds = lines.reduce((sum, l) => {
    const n = Number(l.amountPounds);
    return sum + (Number.isFinite(n) && n >= 0 ? Math.round(n) : 0);
  }, 0);

  async function handleSendQuote() {
    const parsed = lines
      .map((l) => ({
        description: l.description.trim(),
        amountPounds: Math.round(Number(l.amountPounds)),
      }))
      .filter((l) => l.description.length > 0 && Number.isFinite(l.amountPounds));

    if (parsed.length === 0) {
      setError("Add at least one line item with a description and whole-pound amount.");
      return;
    }

    setPending(true);
    setError(null);
    const res = await vendorQuoteAction(quoteId, { kind: "build", lines: parsed });
    setPending(false);
    if (!res.ok) {
      setError(res.error?.message ?? "Could not send quote.");
      return;
    }
    onOpenChange(false);
  }

  async function handleDecline() {
    setPending(true);
    setError(null);
    const res = await vendorQuoteAction(quoteId, {
      kind: "decline",
      reason: declineReason.trim() || undefined,
    });
    setPending(false);
    if (!res.ok) {
      setError(res.error?.message ?? "Could not decline quote.");
      return;
    }
    onOpenChange(false);
  }

  const inputClass =
    "w-full rounded-sm border border-line-2 bg-surface-2 px-3 py-2 text-[13.5px] text-ink outline-none focus:border-gold-500 focus:bg-surface";

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-200 bg-leaf-950/55 backdrop-blur-xs" />
        <Dialog.Content className="fixed inset-y-0 right-0 z-200 flex w-[min(480px,94vw)] flex-col rounded-l-lg border-l border-line bg-surface p-6 shadow-drawer focus:outline-none">
          <div className="flex items-start justify-between gap-3">
            <div>
              <Dialog.Title className="font-serif text-[1.25rem] font-semibold leading-tight text-ink">
                Quote for {customerName}
              </Dialog.Title>
              <p className="mt-1 line-clamp-2 text-[12.5px] text-mut">{requestDescription}</p>
            </div>
            <Dialog.Close
              aria-label="Close"
              className="rounded-full p-1.5 text-mut hover:bg-surface-2 hover:text-ink"
            >
              <X className="size-4" />
            </Dialog.Close>
          </div>

          <div className="mt-5 flex-1 overflow-y-auto pr-1">
            {declineMode ? (
              <div className="space-y-3">
                <label className="block text-[12px] font-semibold uppercase tracking-wide text-mut">
                  Reason for declining (optional)
                </label>
                <textarea
                  value={declineReason}
                  onChange={(e) => setDeclineReason(e.target.value)}
                  rows={4}
                  maxLength={500}
                  placeholder="Let the customer know why you cannot quote…"
                  className={inputClass}
                />
              </div>
            ) : (
              <div className="space-y-3">
                {lines.map((line, idx) => (
                  <div key={line.id} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={line.description}
                      onChange={(e) =>
                        setLines((prev) =>
                          prev.map((p) =>
                            p.id === line.id ? { ...p, description: e.target.value } : p,
                          ),
                        )
                      }
                      placeholder={`Line item ${idx + 1}`}
                      className={inputClass}
                    />
                    <div className="relative w-28 shrink-0">
                      <span className="pointer-events-none absolute left-2.5 top-2 text-[13px] text-mut">
                        £
                      </span>
                      <input
                        type="number"
                        min={0}
                        max={100000}
                        value={line.amountPounds}
                        onChange={(e) =>
                          setLines((prev) =>
                            prev.map((p) =>
                              p.id === line.id ? { ...p, amountPounds: e.target.value } : p,
                            ),
                          )
                        }
                        placeholder="0"
                        className={`${inputClass} pl-6`}
                      />
                    </div>
                    {lines.length > 1 && (
                      <button
                        type="button"
                        aria-label="Remove line"
                        onClick={() => setLines((prev) => prev.filter((p) => p.id !== line.id))}
                        className="rounded-full p-1.5 text-mut hover:text-blush-d"
                      >
                        <Trash2 className="size-4" />
                      </button>
                    )}
                  </div>
                ))}

                {lines.length < 20 && (
                  <button
                    type="button"
                    onClick={() =>
                      setLines((prev) => [
                        ...prev,
                        { id: Date.now() + prev.length, description: "", amountPounds: "" },
                      ])
                    }
                    className="inline-flex items-center gap-1.5 text-[13px] font-medium text-leaf-700 hover:underline"
                  >
                    <Plus className="size-3.5" /> Add line item
                  </button>
                )}

                <div className="mt-4 flex items-center justify-between rounded-md border border-line bg-surface-2 px-4 py-3">
                  <span className="text-[13px] font-medium text-ink-2">Total quote</span>
                  <span className="font-serif text-[1.2rem] font-semibold text-ink">
                    £{totalPounds.toFixed(2)}
                  </span>
                </div>
              </div>
            )}
          </div>

          {error && <p className="mt-3 text-[13px] text-blush-d">{error}</p>}

          <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
            {declineMode ? (
              <>
                <button
                  type="button"
                  onClick={() => setDeclineMode(false)}
                  className="rounded-full border border-line-2 bg-surface-2 px-4 py-2 text-[13px] font-medium text-ink-2"
                >
                  Back to quote
                </button>
                <button
                  type="button"
                  disabled={pending}
                  onClick={handleDecline}
                  className="rounded-full bg-blush-d px-5 py-2.5 text-[13.5px] font-semibold text-cream disabled:opacity-50"
                >
                  {pending ? "Declining…" : "Confirm decline"}
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setDeclineMode(true)}
                  className="text-[13px] font-medium text-blush-d hover:underline"
                >
                  Decline request
                </button>
                <button
                  type="button"
                  disabled={pending}
                  onClick={handleSendQuote}
                  className="rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-5 py-2.5 text-[13.5px] font-semibold text-gold-ink shadow-gold active:scale-[0.97] disabled:opacity-50"
                >
                  {pending ? "Sending…" : "Send quote"}
                </button>
              </>
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
