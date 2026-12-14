"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ShieldCheck } from "lucide-react";
import { ConvertEnquiryResponseSchema, type BulkEnquiryDto } from "@servyn/shared";
import { formatPence } from "@/lib/format-pence";

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  enquiry: BulkEnquiryDto;
}

export function ConvertToOrderConfirmDialog({ open, onOpenChange, enquiry }: Props) {
  const router = useRouter();
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function handleConfirm() {
    setError(null);
    setLoading(true);
    try {
      const res = await fetch(`/api/v1/bulk-enquiries/${enquiry.id}/convert`, {
        method: "POST",
      });
      const raw: unknown = await res.json();
      const parsed = ConvertEnquiryResponseSchema.safeParse(raw);
      if (parsed.success && parsed.data.ok) {
        onOpenChange(false);
        router.push(`/checkout?orderId=${parsed.data.data.orderId}`);
      } else {
        const msg =
          parsed.success && !parsed.data.ok
            ? parsed.data.error.message
            : "Failed to convert enquiry. Please try again.";
        setError(msg);
      }
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  const total = enquiry.quoteTotalMinor ?? 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[440px] rounded-xl border border-line bg-surface p-6 shadow-modal">
        <DialogHeader>
          <DialogTitle className="font-serif text-[18px] font-semibold text-ink">
            Confirm your order
          </DialogTitle>
        </DialogHeader>

        <div className="mt-4 flex flex-col gap-3.5">
          <div className="rounded-lg border border-line bg-surface-2 p-3.5 text-[13px]">
            <p className="text-mut">Product</p>
            <p className="mt-0.5 font-semibold text-ink">{enquiry.productTitle}</p>
          </div>

          {enquiry.quoteLines && enquiry.quoteLines.length > 0 && (
            <div className="rounded-lg border border-line bg-surface-2 p-3.5">
              <p className="mb-2 text-[12px] font-bold uppercase tracking-[0.12em] text-mut">
                Quote breakdown
              </p>
              <table className="w-full text-[12.5px]">
                <tbody>
                  {enquiry.quoteLines.map((line, i) => (
                    <tr key={i} className="border-b border-line last:border-0">
                      <td className="py-1.5 text-ink">{line.description}</td>
                      <td className="py-1.5 text-right text-mut">
                        {line.quantity} × {formatPence(line.unitPriceMinor)}
                      </td>
                      <td className="py-1.5 pl-3 text-right font-semibold text-ink tabular-nums">
                        {formatPence(line.unitPriceMinor * line.quantity)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="mt-2 flex items-baseline justify-between border-t border-line pt-2">
                <span className="text-[13px] font-semibold text-ink">Total</span>
                <span className="font-serif text-[20px] font-bold text-ink tabular-nums">
                  {formatPence(total)}
                </span>
              </div>
            </div>
          )}

          <div className="flex items-start gap-2 rounded-lg border border-line bg-surface-2 p-3 text-[12px] text-mut">
            <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-leaf-700" />
            <span>
              <strong className="text-ink">Protected payment:</strong> your payment is held by
              Stripe and released to the seller once your order is confirmed as delivered.
            </span>
          </div>

          <p className="text-[12.5px] text-mut">
            Delivery method and address will be confirmed on the next screen.
          </p>

          {error && (
            <p className="rounded-md bg-blush px-3 py-2 text-[13px] text-danger">{error}</p>
          )}

          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              onClick={handleConfirm}
              disabled={loading}
              className="w-full rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 py-3 text-[13.5px] font-bold text-gold-ink shadow-gold disabled:opacity-60"
            >
              {loading ? "Creating order…" : "Convert to order & pay"}
            </button>
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="w-full rounded-full border border-line-2 py-3 text-[13.5px] font-semibold text-ink hover:border-leaf-500"
            >
              Cancel
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
