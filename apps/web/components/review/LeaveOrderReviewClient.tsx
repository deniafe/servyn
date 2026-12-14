"use client";

import * as React from "react";
import Link from "next/link";
import { Star, CheckCircle2 } from "lucide-react";
import { ReviewGuidelinesDialog } from "./ReviewGuidelinesDialog";

interface LeaveOrderReviewClientProps {
  orderId: string;
  productTitle: string;
}

const MAX_BODY = 2000;
const COUNTER_THRESHOLD = 1500;

export function LeaveOrderReviewClient({
  orderId,
  productTitle,
}: LeaveOrderReviewClientProps) {
  const [rating, setRating] = React.useState(0);
  const [hovered, setHovered] = React.useState(0);
  const [body, setBody] = React.useState("");
  const [guidelinesOpen, setGuidelinesOpen] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [submitted, setSubmitted] = React.useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (rating === 0) {
      setError("Please select a star rating.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/orders/${encodeURIComponent(orderId)}/reviews`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId, rating, body: body.trim() || undefined }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as {
          error?: { message?: string };
        } | null;
        const msg =
          data?.error?.message ?? "Could not submit your review. Please try again.";
        setError(msg);
        return;
      }
      setSubmitted(true);
    } catch {
      setError("Something went wrong. Please check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  }

  if (submitted) {
    return (
      <div className="rounded-lg border border-leaf-200 bg-leaf-50 px-5 py-6 text-center shadow-soft">
        <CheckCircle2 className="mx-auto size-10 text-leaf-600" aria-hidden />
        <p className="mt-3 font-serif text-[1.2rem] font-semibold text-ink">
          Thank you for your review
        </p>
        <p className="mt-1 text-[13.5px] text-ink-2">
          Your review is checked before appearing publicly.
        </p>
        <Link
          href={`/orders/${encodeURIComponent(orderId)}`}
          className="mt-5 inline-block rounded-full bg-leaf-800 px-5 py-2.5 text-[14px] font-medium text-cream hover:bg-leaf-700 active:scale-[0.97]"
        >
          Back to order
        </Link>
      </div>
    );
  }

  const displayRating = hovered || rating;

  return (
    <>
      <ReviewGuidelinesDialog open={guidelinesOpen} onClose={() => setGuidelinesOpen(false)} />
      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Star picker */}
        <div>
          <label className="block text-[13px] font-semibold text-ink">
            Your rating <span className="text-blush-d">*</span>
          </label>
          <div className="mt-2 flex items-center gap-1.5" role="group" aria-label="Star rating">
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                type="button"
                onClick={() => setRating(star)}
                onMouseEnter={() => setHovered(star)}
                onMouseLeave={() => setHovered(0)}
                aria-label={`${star} star${star === 1 ? "" : "s"}`}
                className="rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-gold-500"
              >
                <Star
                  className={`size-8 transition-colors ${
                    star <= displayRating
                      ? "fill-gold-500 text-gold-500"
                      : "fill-none text-line"
                  }`}
                  aria-hidden
                />
              </button>
            ))}
          </div>
          {rating > 0 && (
            <p className="mt-1 text-[12px] text-mut">
              {["", "Poor", "Below average", "Average", "Good", "Excellent"][rating]}
            </p>
          )}
        </div>

        {/* Body */}
        <div>
          <label htmlFor="review-body" className="block text-[13px] font-semibold text-ink">
            Written feedback{" "}
            <span className="font-normal text-mut">(optional)</span>
          </label>
          <textarea
            id="review-body"
            value={body}
            onChange={(e) => setBody(e.target.value.slice(0, MAX_BODY))}
            rows={5}
            maxLength={MAX_BODY}
            placeholder={`How was your order of "${productTitle}"?`}
            className="mt-1.5 w-full resize-y rounded-md border-[1.5px] border-line-2 bg-surface-2 px-3.5 py-2.5 text-[14px] text-ink placeholder:text-mut focus:border-gold-500 focus:bg-surface focus:outline-none"
          />
          {body.length >= COUNTER_THRESHOLD && (
            <p className="mt-1 text-right text-[11.5px] text-mut">
              {body.length}/{MAX_BODY}
            </p>
          )}
        </div>

        {/* Error */}
        {error && (
          <p className="text-[13px] font-medium text-blush-d" role="alert">
            {error}
          </p>
        )}

        {/* Guidelines link */}
        <p className="text-[12.5px] text-mut">
          Your review is checked before appearing publicly.{" "}
          <button
            type="button"
            onClick={() => setGuidelinesOpen(true)}
            className="font-medium text-leaf-700 underline hover:text-leaf-900"
          >
            Review guidelines
          </button>
        </p>

        {/* Submit */}
        <button
          type="submit"
          disabled={submitting || rating === 0}
          className="w-full rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-5 py-2.5 text-[14.5px] font-semibold text-gold-ink shadow-gold active:scale-[0.97] disabled:opacity-50"
        >
          {submitting ? "Submitting…" : "Submit review"}
        </button>
      </form>
    </>
  );
}
