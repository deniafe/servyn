import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { Star } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { getDb } from "@servyn/db";
import { createReviewsRepository } from "@servyn/domain-reviews";
import { asVendorId } from "@servyn/core";
import { VendorReviewsClient, type VendorReviewItem } from "@/components/review/VendorReviewsClient";

export const metadata: Metadata = {
  title: "My reviews — Servyn Vendor",
  robots: { index: false, follow: false },
};

async function VendorReviewsContent() {
  const gate = await requireRole("vendor", { returnTo: "/vendor/reviews" });
  if (!gate.allowed) return null;

  const vendorId = gate.session.identity.vendorProfile?.id as string | undefined;
  if (!vendorId) {
    return (
      <div className="rounded-lg border border-line bg-surface px-5 py-6 text-[13.5px] text-ink-2 shadow-soft">
        No vendor profile found. Please complete vendor onboarding first.
      </div>
    );
  }

  const db = getDb();
  const repo = createReviewsRepository(db);
  const reviews = await repo.findPublishedReviewsByVendorId(asVendorId(vendorId));

  const items: VendorReviewItem[] = reviews.map((r) => ({
    id: r.id as string,
    rating: r.rating,
    body: r.body,
    createdAt: r.createdAt.toISOString(),
    customerName: "Customer", // anonymised label; real name not stored on review
    vendorReply: r.vendorReply,
    vendorRepliedAt: r.vendorRepliedAt?.toISOString() ?? null,
  }));

  const avgRating =
    items.length > 0
      ? (items.reduce((sum, r) => sum + r.rating, 0) / items.length).toFixed(1)
      : null;

  return (
    <div className="space-y-6">
      <div>
        <Link href="/vendor" className="text-[13px] font-medium text-leaf-700 hover:underline">
          ← Back to dashboard
        </Link>
        <div className="mt-3 flex items-center gap-3">
          <Star className="size-6 fill-gold-400 text-gold-400" aria-hidden />
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-gold-600">
              Reviews
            </p>
            <h1 className="font-serif text-[1.6rem] font-semibold leading-tight text-ink">
              Customer reviews
            </h1>
          </div>
        </div>
      </div>

      {avgRating && (
        <div className="rounded-lg border border-line bg-surface p-5 shadow-soft">
          <p className="text-[12px] uppercase tracking-wide text-mut">Your average rating</p>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-serif text-[2rem] font-bold tabular-nums text-ink">
              {avgRating}
            </span>
            <div className="flex items-center gap-0.5">
              {[1, 2, 3, 4, 5].map((s) => (
                <Star
                  key={s}
                  className="size-4 fill-gold-500 text-gold-500"
                  aria-hidden
                />
              ))}
            </div>
            <span className="text-[13px] text-mut">
              ({items.length} review{items.length === 1 ? "" : "s"})
            </span>
          </div>
        </div>
      )}

      <VendorReviewsClient reviews={items} />
    </div>
  );
}

export default function VendorReviewsPage() {
  return (
    <Suspense fallback={<div className="h-96 rounded-lg bg-surface" />}>
      <VendorReviewsContent />
    </Suspense>
  );
}
