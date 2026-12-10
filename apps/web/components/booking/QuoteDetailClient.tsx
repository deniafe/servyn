"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { acceptQuoteAction, declineQuoteAction } from "@/app/(customer)/bookings/actions";

export function QuoteDetailClient({
  quoteId,
  canAccept,
  bookingId,
}: {
  quoteId: string;
  canAccept: boolean;
  bookingId: string | null;
}) {
  const router = useRouter();
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function handleAccept() {
    setPending(true);
    setError(null);
    const res = await acceptQuoteAction(quoteId);
    if (!res.ok) {
      setError(res.error.message);
      setPending(false);
      return;
    }
    router.push(`/bookings/${encodeURIComponent(res.data.bookingId)}`);
  }

  async function handleDecline() {
    setPending(true);
    setError(null);
    const res = await declineQuoteAction(quoteId);
    setPending(false);
    if (!res.ok) {
      setError(res.error.message);
      return;
    }
    router.refresh();
  }

  return (
    <div className="space-y-3">
      {error && <p className="text-[13px] text-blush-d">{error}</p>}
      <div className="flex flex-wrap gap-3">
        {canAccept && (
          <>
            <button
              type="button"
              disabled={pending}
              onClick={handleAccept}
              className="rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-5 py-2.5 text-[13.5px] font-semibold text-gold-ink shadow-gold active:scale-[0.97] disabled:opacity-50"
            >
              {pending ? "Creating booking…" : "Accept quote & continue to payment"}
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={handleDecline}
              className="rounded-full border border-line-2 bg-surface px-5 py-2.5 text-[13.5px] font-medium text-blush-d hover:border-blush-d disabled:opacity-50"
            >
              Decline
            </button>
          </>
        )}
        {bookingId && (
          <button
            type="button"
            onClick={() => router.push(`/bookings/${encodeURIComponent(bookingId)}`)}
            className="rounded-full bg-leaf-800 px-5 py-2.5 text-[13.5px] font-semibold text-cream"
          >
            View booking
          </button>
        )}
      </div>
    </div>
  );
}
