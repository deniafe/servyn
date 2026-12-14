"use client";
import * as React from "react";
import { Flag } from "lucide-react";
import { useUser } from "@clerk/nextjs";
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
import {
  LISTING_REPORT_REASONS,
  type ListingReportReason,
} from "@servyn/shared";

export interface ReportListingDialogProps {
  productSlug: string;
  productTitle: string;
  productHref: string;
}

const REASON_LABELS: Record<ListingReportReason, string> = {
  counterfeit: "Suspected counterfeit or inauthentic item",
  offensive: "Offensive content",
  prohibited: "Prohibited listing",
  pricing: "Misleading price or availability",
  other: "Something else",
};

/** Report-listing dialog on the product detail page (U24). */
export function ReportListingDialog({
  productSlug,
  productTitle,
  productHref,
}: ReportListingDialogProps) {
  const { user } = useUser();
  const [open, setOpen] = React.useState(false);
  const [signInOpen, setSignInOpen] = React.useState(false);
  const [reason, setReason] = React.useState<ListingReportReason>("counterfeit");
  const [details, setDetails] = React.useState("");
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
    setSubmitting(true);
    try {
      const res = await fetch(`/api/v1/products/${encodeURIComponent(productSlug)}/report`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason, details: details.trim() || undefined }),
      });
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        error?: { message?: string };
      } | null;
      if (!res.ok || !json?.ok) {
        setError(json?.error?.message ?? "We couldn't file that report. Please try again.");
        return;
      }
      setOpen(false);
      setDetails("");
      toast("Thanks — our team will review this listing.");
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
        className="inline-flex cursor-pointer items-center gap-1.5 text-[11.5px] font-semibold text-mut underline-offset-4 hover:text-ink hover:underline"
      >
        <Flag className="size-3.5" aria-hidden="true" />
        Report this listing
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md rounded-[22px] border border-line bg-surface p-6 shadow-modal">
          <DialogHeader>
            <DialogTitle className="font-serif text-lg font-semibold text-ink">
              Report {productTitle}
            </DialogTitle>
            <DialogDescription className="text-[13px] text-ink-2">
              Tell us what&apos;s wrong with this listing. Reports go to the
              Servyn trust &amp; safety team — the seller is not told who
              reported them.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleSubmit(e)} className="mt-2 space-y-4">
            {error && (
              <p role="alert" className="text-[11px] font-semibold text-danger">
                {error}
              </p>
            )}
            <div className="space-y-1.5">
              <label htmlFor="report-reason" className="block text-xs font-semibold text-ink-2">
                Reason <span className="text-danger" aria-hidden="true">*</span>
              </label>
              <select
                id="report-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value as ListingReportReason)}
                className="w-full rounded-sm border border-line-2 bg-surface-2 px-3 py-2.5 text-sm font-medium text-ink focus:border-gold-500 focus:bg-surface focus:outline-none"
              >
                {LISTING_REPORT_REASONS.map((value) => (
                  <option key={value} value={value}>
                    {REASON_LABELS[value]}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="report-details" className="block text-xs font-semibold text-ink-2">
                Details <span className="text-[11px] font-normal text-mut">(optional)</span>
              </label>
              <textarea
                id="report-details"
                rows={3}
                maxLength={1000}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder="Anything that helps our team review this listing."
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
                className="cursor-pointer rounded-full bg-leaf-800 px-6 py-2.5 text-sm font-semibold text-cream hover:bg-leaf-700 disabled:opacity-60"
              >
                {submitting ? "Sending…" : "Send report"}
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
