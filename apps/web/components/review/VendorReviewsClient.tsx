"use client";

import * as React from "react";
import Link from "next/link";
import { Star, MessageSquare, Flag } from "lucide-react";
import { VendorReplyDialog } from "./VendorReplyDialog";
import { ReportReviewDialog } from "./ReportReviewDialog";

export interface VendorReviewItem {
  id: string;
  rating: number;
  body: string | null;
  createdAt: string;
  customerName: string;
  vendorReply: string | null;
  vendorRepliedAt: string | null;
}

interface VendorReviewsClientProps {
  reviews: VendorReviewItem[];
}

/** 30-day edit window for vendor replies */
const REPLY_EDIT_MS = 30 * 24 * 60 * 60 * 1000;

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function VendorReviewsClient({ reviews }: VendorReviewsClientProps) {
  const [replyTarget, setReplyTarget] = React.useState<VendorReviewItem | null>(null);
  const [reportTarget, setReportTarget] = React.useState<string | null>(null);
  const [nowMs] = React.useState(() => Date.now());

  if (reviews.length === 0) {
    return (
      <div className="rounded-lg border border-line bg-surface py-16 text-center shadow-soft">
        <Star className="mx-auto size-10 text-line" aria-hidden />
        <p className="mt-3 text-[14px] font-semibold text-ink">No reviews yet</p>
        <p className="mt-1 text-[13px] text-mut">
          Reviews appear here after customers complete bookings.
        </p>
        <Link
          href="/services"
          className="mt-4 inline-block text-[13px] font-medium text-leaf-700 underline hover:text-leaf-900"
        >
          View your public profile →
        </Link>
      </div>
    );
  }

  return (
    <>
      {replyTarget && (
        <VendorReplyDialog
          open
          onClose={() => setReplyTarget(null)}
          reviewId={replyTarget.id}
          existingReply={replyTarget.vendorReply}
        />
      )}
      {reportTarget && (
        <ReportReviewDialog
          open
          onClose={() => setReportTarget(null)}
          reviewId={reportTarget}
        />
      )}

      <div className="space-y-4">
        {reviews.map((review) => {
          const canEdit =
            review.vendorRepliedAt !== null &&
            nowMs - new Date(review.vendorRepliedAt).getTime() < REPLY_EDIT_MS;

          return (
            <div
              key={review.id}
              className="rounded-lg border border-line bg-surface p-5 shadow-soft"
            >
              {/* Header */}
              <div className="flex items-start gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-leaf-800 font-serif text-[12.5px] font-bold text-cream">
                  {review.customerName
                    .split(/\s+/)
                    .map((w) => w[0] ?? "")
                    .join("")
                    .slice(0, 2)
                    .toUpperCase() || "C"}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[13.5px] font-semibold text-ink">
                      {review.customerName}
                    </span>
                    <div
                      className="flex items-center gap-0.5"
                      aria-label={`${review.rating} out of 5 stars`}
                    >
                      {[1, 2, 3, 4, 5].map((s) => (
                        <Star
                          key={s}
                          className={`size-3 ${s <= review.rating ? "fill-gold-500 text-gold-500" : "fill-none text-line"}`}
                          aria-hidden
                        />
                      ))}
                    </div>
                    <span className="text-[12px] text-mut">{formatDate(review.createdAt)}</span>
                  </div>
                  {review.body && (
                    <p className="mt-1.5 text-[13.5px] leading-relaxed text-ink-2">{review.body}</p>
                  )}
                </div>
              </div>

              {/* Vendor reply */}
              {review.vendorReply && (
                <div className="ml-12 mt-3 rounded-md border border-line bg-surface-2 px-3 py-2.5">
                  <p className="text-[11.5px] font-semibold not-italic text-leaf-700">
                    Your response
                    {review.vendorRepliedAt && (
                      <span className="ml-1 font-normal text-mut">
                        · {formatDate(review.vendorRepliedAt)}
                      </span>
                    )}
                  </p>
                  <p className="mt-1 text-[13px] italic text-ink-2">{review.vendorReply}</p>
                </div>
              )}

              {/* Actions */}
              <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
                <button
                  type="button"
                  onClick={canEdit || !review.vendorReply ? () => setReplyTarget(review) : undefined}
                  disabled={review.vendorReply !== null && !canEdit}
                  className="flex items-center gap-1.5 rounded-full border border-line-2 bg-surface-2 px-3 py-1 text-[13px] font-medium text-ink-2 hover:bg-surface active:scale-[0.97] disabled:cursor-default disabled:opacity-50"
                >
                  <MessageSquare className="size-3.5" aria-hidden />
                  {review.vendorReply
                    ? canEdit
                      ? "Edit reply"
                      : "Replied"
                    : "Reply"}
                </button>
                <button
                  type="button"
                  onClick={() => setReportTarget(review.id)}
                  className="flex items-center gap-1.5 rounded-full border border-line-2 bg-surface-2 px-3 py-1 text-[13px] font-medium text-mut hover:text-ink active:scale-[0.97]"
                >
                  <Flag className="size-3.5" aria-hidden />
                  Report
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}
