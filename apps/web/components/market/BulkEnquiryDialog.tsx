"use client";
import * as React from "react";
import { useUser } from "@clerk/nextjs";
import { Boxes } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { SignInPromptDialog } from "@/components/auth/SignInPromptDialog";
import { toast } from "@/lib/toast";

export interface BulkEnquiryDialogProps {
  productId: string;
  productSlug: string;
  productTitle: string;
  productHref: string;
  minBulkQty: number | null;
}

/** Bulk enquiry form on the product detail page (U24 — submission only). */
export function BulkEnquiryDialog({
  productId,
  productSlug,
  productTitle,
  productHref,
  minBulkQty,
}: BulkEnquiryDialogProps) {
  const { user } = useUser();
  const [open, setOpen] = React.useState(false);
  const [signInOpen, setSignInOpen] = React.useState(false);
  const [qty, setQty] = React.useState(minBulkQty ? String(minBulkQty) : "10");
  const [message, setMessage] = React.useState("");
  const [contactNote, setContactNote] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  function handleTriggerClick() {
    if (!user) {
      setSignInOpen(true);
      return;
    }
    setError(null);
    setOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    const qtyNum = parseInt(qty, 10);
    const trimmed = message.trim();
    if (isNaN(qtyNum) || qtyNum < 1 || trimmed.length < 10) {
      setError("Enter a quantity and a message of at least 10 characters.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch(
        `/api/v1/products/${encodeURIComponent(productSlug)}/bulk-enquiry`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            qty: qtyNum,
            message: trimmed,
            contactNote: contactNote.trim() || undefined,
          }),
        },
      );
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        error?: { message?: string };
      } | null;
      if (!res.ok || !json?.ok) {
        setError(json?.error?.message ?? "We couldn't send that enquiry. Please try again.");
        return;
      }
      setOpen(false);
      setMessage("");
      setContactNote("");
      toast("Enquiry sent — the seller will reply with a quote.");
    } catch {
      setError("Network error — please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={handleTriggerClick}
        data-product-id={productId}
        className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-full border border-line-2 bg-surface-2 px-5 py-3 text-xs font-semibold text-ink hover:border-leaf-600"
      >
        <Boxes className="size-4 text-leaf-700" aria-hidden="true" />
        <span>Request a bulk quote</span>
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg rounded-[22px] border border-line bg-surface p-6 shadow-modal">
          <DialogHeader>
            <DialogTitle className="font-serif text-lg font-semibold text-ink">
              Bulk enquiry — {productTitle}
            </DialogTitle>
            <DialogDescription className="text-[13px] text-ink-2">
              Tell the seller how many you need and any timing or delivery
              details. They&apos;ll reply with a quote — no payment is taken now.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleSubmit(e)} className="mt-2 space-y-4">
            {error && (
              <p role="alert" className="text-[11px] font-semibold text-danger">
                {error}
              </p>
            )}
            <div className="space-y-1.5">
              <label htmlFor="bulk-qty" className="block text-xs font-semibold text-ink-2">
                Quantity needed <span className="text-danger" aria-hidden="true">*</span>
              </label>
              <input
                id="bulk-qty"
                type="number"
                min={1}
                required
                value={qty}
                onChange={(e) => setQty(e.target.value)}
                className="w-full rounded-sm border border-line-2 bg-surface-2 px-3 py-2 text-sm text-ink focus:border-gold-500 focus:bg-surface focus:outline-none"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="bulk-message" className="block text-xs font-semibold text-ink-2">
                Your message <span className="text-danger" aria-hidden="true">*</span>
              </label>
              <textarea
                id="bulk-message"
                rows={4}
                minLength={10}
                maxLength={1000}
                required
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="e.g. Catering for a 120-guest event in March — need 200 units with delivery."
                className="w-full rounded-sm border border-line-2 bg-surface-2 px-3 py-2 text-sm text-ink placeholder:text-mut focus:border-gold-500 focus:bg-surface focus:outline-none"
              />
              <p className="text-right text-[11px] text-mut">{message.length}/1000</p>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="bulk-contact" className="block text-xs font-semibold text-ink-2">
                Contact note <span className="text-[11px] font-normal text-mut">(optional)</span>
              </label>
              <input
                id="bulk-contact"
                type="text"
                maxLength={200}
                value={contactNote}
                onChange={(e) => setContactNote(e.target.value)}
                placeholder="Best time to reach you"
                className="w-full rounded-sm border border-line-2 bg-surface-2 px-3 py-2 text-sm text-ink placeholder:text-mut focus:border-gold-500 focus:bg-surface focus:outline-none"
              />
            </div>
            <DialogFooter>
              <button
                type="button"
                onClick={() => setOpen(false)}
                disabled={submitting}
                className="cursor-pointer rounded-full border border-line-2 px-5 py-2.5 text-sm font-semibold text-ink-2 hover:border-leaf-500 hover:bg-leaf-50 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-6 py-2.5 text-sm font-semibold text-gold-ink shadow-gold transition-all hover:brightness-105 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting ? "Sending…" : "Send enquiry"}
              </button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <SignInPromptDialog
        open={signInOpen}
        onOpenChange={setSignInOpen}
        redirectUrl={productHref}
      />
    </>
  );
}
