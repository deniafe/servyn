import { CircleAlert } from "lucide-react";

/**
 * U15 (page inventory §4.5): the "under review" state explainer shown on the
 * booking detail when the payment is disputed / under review, so customers
 * understand why a payout is paused. Server component — static copy.
 */
export function UnderReviewExplainer({ reason }: { reason: string | null }) {
  return (
    <div className="rounded-lg border border-line bg-surface px-5 py-4 shadow-soft">
      <p className="flex items-center gap-2 text-[13.5px] font-semibold text-ink">
        <CircleAlert className="size-4 text-sky-d" aria-hidden="true" />
        Payment paused while under review
      </p>
      <p className="mt-1.5 text-[13px] leading-[1.6] text-ink-2">
        A problem was reported on this booking, so the protected payment is paused —
        nothing is released to the vendor, and no automatic release will happen, while
        our team reviews it.
        {reason ? ` Reported issue: ${reason.replace(/_/g, " ")}.` : ""}
      </p>
      <p className="mt-1.5 text-[13px] leading-[1.6] text-ink-2">
        You can add more information in your Servyn chat with the vendor at any time.
        We&apos;ll be in touch as soon as there&apos;s an outcome, and any refund is worked
        out from there.
      </p>
    </div>
  );
}
