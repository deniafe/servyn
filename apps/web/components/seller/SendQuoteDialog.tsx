"use client";
import * as React from "react";
import { X, Plus, Trash2 } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  BulkEnquiryDetailResponseSchema,
  type BulkEnquiryDto,
  type BulkQuoteLine,
} from "@servyn/shared";
import { formatPence, penceFromGBPInput } from "@/lib/format-pence";

interface Props {
  enquiry: BulkEnquiryDto | null;
  onClose: () => void;
  onSent: (enquiry: BulkEnquiryDto) => void;
}

type EditableQuoteLine = BulkQuoteLine & { _key: string; priceInput: string };

const EMPTY_LINE = (): EditableQuoteLine => ({
  _key: crypto.randomUUID(),
  description: "",
  unitPriceMinor: 0,
  priceInput: "",
  quantity: 1,
});

export function SendQuoteDialog({ enquiry, onClose, onSent }: Props) {
  const shouldReduceMotion = useReducedMotion();
  const [lines, setLines] = React.useState<EditableQuoteLine[]>([EMPTY_LINE()]);
  const [notes, setNotes] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const total = lines.reduce((s, l) => s + l.unitPriceMinor * l.quantity, 0);

  function addLine() {
    setLines((prev) => [...prev, EMPTY_LINE()]);
  }

  function removeLine(key: string) {
    setLines((prev) => prev.filter((l) => l._key !== key));
  }

  function updateLine(key: string, field: keyof BulkQuoteLine, raw: string) {
    setLines((prev) =>
      prev.map((l) => {
        if (l._key !== key) return l;
        if (field === "description") return { ...l, description: raw };
        if (field === "quantity") {
          const parsedQty = parseInt(raw, 10);
          return { ...l, quantity: Number.isFinite(parsedQty) && parsedQty >= 1 ? parsedQty : 1 };
        }
        if (field === "unitPriceMinor") {
          return { ...l, priceInput: raw, unitPriceMinor: penceFromGBPInput(raw) };
        }
        return l;
      }),
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!enquiry) return;
    setError(null);

    const validLines = lines.filter(
      (l) => l.description.trim() && l.unitPriceMinor > 0 && l.quantity > 0,
    );
    if (validLines.length === 0) {
      setError("Please add at least one valid quote line.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(`/api/v1/seller/enquiries/${enquiry.id}/quote`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lines: validLines.map(({ description, unitPriceMinor, quantity }) => ({
            description,
            unitPriceMinor,
            quantity,
          })),
          notes: notes.trim() || undefined,
        }),
      });
      const raw: unknown = await res.json();
      const parsed = BulkEnquiryDetailResponseSchema.safeParse(raw);
      if (parsed.success && parsed.data.ok) {
        onSent(parsed.data.data.enquiry);
        onClose();
      } else {
        const msg =
          parsed.success && !parsed.data.ok
            ? parsed.data.error.message
            : "Failed to send quote.";
        setError(msg);
      }
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  React.useEffect(() => {
    if (!enquiry) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [enquiry, onClose]);

  return (
    <AnimatePresence>
      {enquiry && (
        <>
          <motion.div
            aria-hidden="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="fixed inset-0 z-[120] bg-leaf-950/40 backdrop-blur-[3px]"
          />
          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-label="Send quote"
            initial={shouldReduceMotion ? { opacity: 0 } : { x: "100%" }}
            animate={shouldReduceMotion ? { opacity: 1 } : { x: "0%" }}
            exit={shouldReduceMotion ? { opacity: 0 } : { x: "100%" }}
            transition={
              shouldReduceMotion
                ? { duration: 0.18 }
                : { duration: 0.32, ease: [0.22, 0.75, 0.25, 1] }
            }
            className="fixed top-0 right-0 bottom-0 z-[121] flex w-full max-w-[560px] flex-col bg-surface shadow-drawer"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-line px-6 py-5">
              <div>
                <h2 className="font-serif text-[17px] font-semibold text-ink">Send a quote</h2>
                <p className="mt-0.5 text-[12px] text-mut">{enquiry.productTitle}</p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="flex size-8 cursor-pointer items-center justify-center rounded-full bg-surface-2 text-ink-2 hover:bg-cream-2 hover:text-ink"
              >
                <X className="size-4" />
              </button>
            </div>

            {/* Body */}
            <form
              id="send-quote-form"
              onSubmit={handleSubmit}
              className="flex flex-1 flex-col overflow-y-auto px-6 py-6"
            >
              {/* Request summary */}
              <div className="mb-5 rounded-lg border border-line bg-surface-2 p-3.5 text-[13px]">
                <p className="text-mut">Customer requested</p>
                <p className="mt-0.5 font-semibold text-ink">
                  {enquiry.request.quantity} units
                  {enquiry.request.notes ? ` · "${enquiry.request.notes}"` : ""}
                </p>
              </div>

              {/* Quote lines */}
              <p className="mb-2 text-[12px] font-bold uppercase tracking-[0.12em] text-mut">
                Quote lines
              </p>
              <div className="flex flex-col gap-3">
                {lines.map((line) => (
                  <div
                    key={line._key}
                    className="rounded-lg border border-line bg-surface p-3.5"
                  >
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-[12px] font-semibold text-ink">Line item</span>
                      {lines.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeLine(line._key)}
                          className="flex size-6 items-center justify-center rounded-full text-mut hover:text-danger"
                          aria-label="Remove line"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      )}
                    </div>
                    <input
                      type="text"
                      placeholder="Description (e.g. Shea Butter 50kg)"
                      value={line.description}
                      onChange={(e) => updateLine(line._key, "description", e.target.value)}
                      className="mb-2 w-full rounded-md border border-line-2 bg-surface-2 px-3 py-2 text-[13px] text-ink placeholder:text-mut focus:border-gold-500 focus:outline-none"
                      required
                    />
                    <div className="flex gap-2">
                      <div className="flex-1">
                        <label className="mb-1 block text-[11px] text-mut">Qty</label>
                        <input
                          type="number"
                          min={1}
                          value={line.quantity}
                          onChange={(e) => updateLine(line._key, "quantity", e.target.value)}
                          className="w-full rounded-md border border-line-2 bg-surface-2 px-3 py-2 text-[13px] text-ink focus:border-gold-500 focus:outline-none"
                        />
                      </div>
                      <div className="flex-1">
                        <label className="mb-1 block text-[11px] text-mut">
                          Unit price (£)
                        </label>
                        <input
                          type="number"
                          min={0.01}
                          step={0.01}
                          placeholder="0.00"
                          value={line.priceInput}
                          onChange={(e) =>
                            updateLine(line._key, "unitPriceMinor", e.target.value)
                          }
                          className="w-full rounded-md border border-line-2 bg-surface-2 px-3 py-2 text-[13px] text-ink focus:border-gold-500 focus:outline-none"
                        />
                      </div>
                      <div className="w-[100px]">
                        <label className="mb-1 block text-[11px] text-mut">Line total</label>
                        <div className="flex h-[38px] items-center rounded-md border border-line bg-surface px-3 text-[13px] font-semibold text-ink tabular-nums">
                          {formatPence(line.unitPriceMinor * line.quantity)}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={addLine}
                className="mt-3 flex items-center gap-1.5 self-start text-[13px] font-semibold text-leaf-700 hover:text-leaf-900"
              >
                <Plus className="size-3.5" />
                Add line
              </button>

              {/* Running total */}
              <div className="mt-5 flex items-baseline justify-between rounded-lg border border-line bg-leaf-50 px-4 py-3">
                <span className="text-[14px] font-semibold text-ink">Quote total</span>
                <span className="font-serif text-[22px] font-bold text-leaf-900 tabular-nums">
                  {formatPence(total)}
                </span>
              </div>

              {/* Notes */}
              <div className="mt-5">
                <label className="mb-1.5 block text-[13px] font-semibold text-ink">
                  Notes{" "}
                  <span className="font-normal text-mut">(optional)</span>
                </label>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  maxLength={500}
                  placeholder="Any additional details for the customer…"
                  className="w-full resize-none rounded-md border border-line-2 bg-surface-2 px-3 py-2 text-[13px] text-ink placeholder:text-mut focus:border-gold-500 focus:outline-none"
                />
              </div>

              {error && (
                <p className="mt-3 rounded-md bg-blush px-3 py-2 text-[13px] text-danger">
                  {error}
                </p>
              )}
            </form>

            {/* Footer */}
            <div className="border-t border-line bg-surface px-6 py-5">
              <button
                type="submit"
                form="send-quote-form"
                disabled={loading}
                className="w-full rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 py-3.5 text-[14px] font-bold text-gold-ink shadow-gold disabled:opacity-60"
              >
                {loading ? "Sending…" : "Send quote to customer"}
              </button>
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
