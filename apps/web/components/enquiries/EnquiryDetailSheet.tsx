"use client";
import * as React from "react";
import Link from "next/link";
import { Package, X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import type { BulkEnquiryDto } from "@servyn/shared";
import { formatPence } from "@/lib/format-pence";
import { ConvertToOrderConfirmDialog } from "@/components/enquiries/ConvertToOrderConfirmDialog";

interface Props {
  enquiry: BulkEnquiryDto | null;
  onClose: () => void;
}

export function EnquiryDetailSheet({ enquiry, onClose }: Props) {
  const shouldReduceMotion = useReducedMotion();
  const [convertOpen, setConvertOpen] = React.useState(false);

  React.useEffect(() => {
    if (!enquiry) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [enquiry, onClose]);

  return (
    <>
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
              aria-label="Enquiry details"
              initial={shouldReduceMotion ? { opacity: 0 } : { x: "100%" }}
              animate={shouldReduceMotion ? { opacity: 1 } : { x: "0%" }}
              exit={shouldReduceMotion ? { opacity: 0 } : { x: "100%" }}
              transition={
                shouldReduceMotion
                  ? { duration: 0.18 }
                  : { duration: 0.32, ease: [0.22, 0.75, 0.25, 1] }
              }
              className="fixed top-0 right-0 bottom-0 z-[121] flex w-full max-w-[520px] flex-col bg-surface shadow-drawer"
            >
              {/* Header */}
              <div className="flex items-center justify-between border-b border-line px-6 py-5">
                <h2 className="font-serif text-[17px] font-semibold text-ink">
                  Enquiry details
                </h2>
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
              <div className="flex-1 overflow-y-auto px-6 py-6">
                {/* Product info */}
                <div className="flex items-center gap-3 rounded-lg border border-line bg-surface-2 p-3.5">
                  <span className="flex size-12 items-center justify-center rounded-[10px] border border-line bg-linear-to-br from-gold-50 to-butter/85 text-[20px]">
                    {enquiry.productImage ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={enquiry.productImage}
                        alt={enquiry.productTitle}
                        className="size-full object-cover rounded-[8px]"
                      />
                    ) : (
                      <Package className="size-5 text-mut" aria-hidden="true" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14px] font-semibold text-ink">
                      {enquiry.productTitle}
                    </p>
                    <Link
                      href={`/market/products/${enquiry.productSlug}`}
                      className="text-[12px] text-leaf-700 hover:underline"
                    >
                      View product page
                    </Link>
                  </div>
                </div>

                {/* Original request */}
                <div className="mt-5">
                  <p className="mb-2 text-[12px] font-bold uppercase tracking-[0.12em] text-mut">
                    Your request
                  </p>
                  <div className="rounded-lg border border-line bg-surface p-4 text-[13.5px]">
                    <div className="flex items-center justify-between">
                      <span className="text-mut">Quantity</span>
                      <span className="font-semibold text-ink">{enquiry.request.quantity}</span>
                    </div>
                    {enquiry.request.notes && (
                      <div className="mt-2 border-t border-line pt-2">
                        <p className="text-mut">Notes</p>
                        <p className="mt-0.5 text-ink">{enquiry.request.notes}</p>
                      </div>
                    )}
                    {enquiry.request.contactNote && (
                      <div className="mt-2 border-t border-line pt-2">
                        <p className="text-mut">Contact note</p>
                        <p className="mt-0.5 text-ink">{enquiry.request.contactNote}</p>
                      </div>
                    )}
                  </div>
                </div>

                {/* Quote lines (shown when state >= quoted) */}
                {(enquiry.state === "quoted" || enquiry.state === "converted") &&
                  enquiry.quoteLines && (
                    <div className="mt-5">
                      <p className="mb-2 text-[12px] font-bold uppercase tracking-[0.12em] text-mut">
                        Quote from seller
                      </p>
                      <div className="rounded-lg border border-line bg-surface p-4">
                        <table className="w-full text-[13px]">
                          <thead>
                            <tr className="border-b border-line text-left text-[11px] text-mut">
                              <th className="pb-2 font-semibold">Description</th>
                              <th className="pb-2 text-right font-semibold">Qty</th>
                              <th className="pb-2 text-right font-semibold">Unit price</th>
                              <th className="pb-2 text-right font-semibold">Total</th>
                            </tr>
                          </thead>
                          <tbody>
                            {enquiry.quoteLines.map((line, i) => (
                              <tr key={i} className="border-b border-line last:border-0">
                                <td className="py-2 text-ink">{line.description}</td>
                                <td className="py-2 text-right text-mut">{line.quantity}</td>
                                <td className="py-2 text-right tabular-nums text-mut">
                                  {formatPence(line.unitPriceMinor)}
                                </td>
                                <td className="py-2 text-right tabular-nums font-semibold text-ink">
                                  {formatPence(line.unitPriceMinor * line.quantity)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                        {enquiry.quoteTotalMinor !== null &&
                          enquiry.quoteTotalMinor !== undefined && (
                            <div className="mt-3 flex items-baseline justify-between border-t border-line pt-3">
                              <span className="text-[14px] font-semibold text-ink">
                                Quote total
                              </span>
                              <span className="font-serif text-[22px] font-bold text-ink tabular-nums">
                                {formatPence(enquiry.quoteTotalMinor)}
                              </span>
                            </div>
                          )}
                      </div>
                    </div>
                  )}

                {/* Declined state */}
                {enquiry.state === "declined" && (
                  <div className="mt-5 rounded-lg border border-line bg-blush/40 p-4 text-[13.5px] text-danger">
                    <p className="font-semibold">This enquiry was declined by the seller.</p>
                    {enquiry.request.declineReason && (
                      <p className="mt-1.5 text-[13px] text-ink-2">
                        Reason: {enquiry.request.declineReason}
                      </p>
                    )}
                    <Link
                      href="/market"
                      className="mt-3 inline-block text-[13px] font-semibold text-leaf-700 hover:underline"
                    >
                      Browse similar products →
                    </Link>
                  </div>
                )}
              </div>

              {/* Footer CTA */}
              {enquiry.state === "quoted" && (
                <div className="border-t border-line bg-surface px-6 py-5">
                  <button
                    type="button"
                    onClick={() => setConvertOpen(true)}
                    className="w-full rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 py-3.5 text-[14px] font-bold text-gold-ink shadow-gold"
                  >
                    Convert to order &amp; pay
                  </button>
                  <p className="mt-2 text-center text-[11.5px] text-mut">
                    Protected payment powered by Stripe.
                  </p>
                </div>
              )}
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {enquiry && (
        <ConvertToOrderConfirmDialog
          open={convertOpen}
          onOpenChange={setConvertOpen}
          enquiry={enquiry}
        />
      )}
    </>
  );
}
