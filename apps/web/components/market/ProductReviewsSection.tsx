import { Star } from "lucide-react";
import Link from "next/link";
import { ProductReviewReportButton } from "@/components/market/ProductReviewReportButton";

export interface ProductReviewSummary {
  id?: string;
  author: string;
  rating: number;
  comment: string;
  date: string;
}

export interface ProductReviewsSectionProps {
  rating: number;
  reviewCount: number;
  soldCount: number;
  reviews: ReadonlyArray<ProductReviewSummary>;
  /** When provided, renders a "Leave a review" CTA linking to the given order review page. */
  reviewCta?: { orderId: string } | null;
}

/**
 * Server-rendered reviews section for the product detail page.
 * Extended in U27: accepts real reviews from DB + an optional reviewCta for
 * customers with a qualifying delivered order.
 */
export function ProductReviewsSection({
  rating,
  reviewCount,
  soldCount,
  reviews,
  reviewCta,
}: ProductReviewsSectionProps) {
  return (
    <section className="mt-8 rounded-[22px] border border-line bg-surface p-5 shadow-soft sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-serif text-xl font-semibold text-ink">Customer reviews</h2>
        <p className="text-xs font-medium text-mut tabular-nums">
          {soldCount} sold ·{" "}
          {rating > 0 && reviewCount > 0
            ? `${rating.toFixed(1)} average (${reviewCount} ${reviewCount === 1 ? "review" : "reviews"})`
            : "No ratings yet"}
        </p>
      </div>
      {reviews.length > 0 ? (
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {reviews.map((review, index) => (
            <article
              key={review.id ?? `${review.author}-${review.date}-${index}`}
              className="rounded-xl border border-line bg-surface-2 p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-ink">{review.author}</p>
                <span className="inline-flex items-center gap-1 text-xs font-bold text-ink tabular-nums">
                  <Star className="size-3.5 fill-gold-500 text-gold-500" aria-hidden="true" />
                  {review.rating.toFixed(1)}
                </span>
              </div>
              {review.comment.trim().length > 0 && (
                <p className="mt-2 text-xs leading-relaxed text-ink-2">
                  &ldquo;{review.comment}&rdquo;
                </p>
              )}
              <div className="mt-2 flex items-center justify-between gap-2">
                <p className="text-[11px] text-mut">{review.date}</p>
                {review.id && <ProductReviewReportButton reviewId={review.id} />}
              </div>
            </article>
          ))}
        </div>
      ) : (
        <p className="mt-3 text-xs text-mut">
          No reviews yet — reviews open once delivered orders exist for this product.
        </p>
      )}

      {/* Review CTA for customers with a qualifying delivered order */}
      {reviewCta && (
        <div className="mt-5 flex items-center gap-3 rounded-lg border border-line bg-surface-2 p-4">
          <Star className="size-4 shrink-0 text-gold-500" aria-hidden="true" />
          <div className="flex-1 min-w-0">
            <p className="text-[13px] font-semibold text-ink">
              {reviews.length === 0 ? "Be the first to leave a review" : "Purchased this item? Leave a review"}
            </p>
            <p className="text-[12px] text-mut">Share your experience to help others in the community.</p>
          </div>
          <Link
            href={`/orders/${reviewCta.orderId}/review`}
            className="shrink-0 rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-4 py-1.5 text-[13px] font-semibold text-gold-ink shadow-gold active:scale-[0.97]"
          >
            Review
          </Link>
        </div>
      )}
    </section>
  );
}
