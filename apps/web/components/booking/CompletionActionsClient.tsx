"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck, TriangleAlert } from "lucide-react";
import { bookingAction } from "@/app/(customer)/bookings/actions";
import { ReportProblemDialog } from "./ReportProblemDialog";

export interface CompletionActionsClientProps {
  bookingId: string;
  vendorName: string;
}

/**
 * U15 (page inventory §4.7): the two completion-confirmation actions —
 * "Everything was satisfactory" (confirm + release) vs "Report a problem"
 * (minimal dispute gate).
 */
export function CompletionActionsClient({
  bookingId,
  vendorName,
}: CompletionActionsClientProps) {
  const router = useRouter();
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [reportOpen, setReportOpen] = React.useState(false);

  async function handleConfirm() {
    setPending(true);
    setError(null);
    const res = await bookingAction(bookingId, { action: "customer_confirm_complete" });
    setPending(false);
    if (!res.ok) {
      setError(res.error.message);
      return;
    }
    router.push(`/bookings/${encodeURIComponent(bookingId)}`);
  }

  return (
    <>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="flex flex-col rounded-lg border border-leaf-200 bg-leaf-50 p-5 shadow-soft">
          <p className="flex items-center gap-2 font-serif text-[1.05rem] font-semibold text-ink">
            <ShieldCheck className="size-5 text-leaf-600" aria-hidden="true" />
            Everything was satisfactory
          </p>
          <p className="mt-1.5 flex-1 text-[13px] leading-[1.55] text-ink-2">
            Confirm the service went well. The protected payment is released to{" "}
            {vendorName} straight away.
          </p>
          <button
            type="button"
            disabled={pending}
            onClick={handleConfirm}
            className="mt-4 rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-5 py-2.5 text-[13.5px] font-semibold text-gold-ink shadow-gold active:scale-[0.97] disabled:opacity-50"
          >
            {pending ? "Confirming…" : "Confirm and release payment"}
          </button>
        </div>

        <div className="flex flex-col rounded-lg border border-line bg-surface p-5 shadow-soft">
          <p className="flex items-center gap-2 font-serif text-[1.05rem] font-semibold text-ink">
            <TriangleAlert className="size-5 text-gold-600" aria-hidden="true" />
            Something wasn&apos;t right
          </p>
          <p className="mt-1.5 flex-1 text-[13px] leading-[1.55] text-ink-2">
            Report a problem with the service. This pauses the payment — nothing is
            released while we look into it, and no automatic release will happen.
          </p>
          <button
            type="button"
            onClick={() => setReportOpen(true)}
            className="mt-4 rounded-full border border-line-2 bg-surface px-5 py-2.5 text-[13.5px] font-medium text-ink-2 transition-colors hover:border-blush-d hover:text-blush-d"
          >
            Report a problem
          </button>
        </div>
      </div>

      {error && <p className="text-[13px] text-blush-d">{error}</p>}

      <ReportProblemDialog
        open={reportOpen}
        onOpenChange={setReportOpen}
        bookingId={bookingId}
      />
    </>
  );
}
