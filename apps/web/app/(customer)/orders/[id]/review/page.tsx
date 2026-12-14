import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { getCurrentIdentity } from "@/lib/auth";
import { getDb } from "@servyn/db";
import { createCommerceRepository } from "@servyn/domain-commerce";
import { createReviewsRepository } from "@servyn/domain-reviews";
import { createProductRepository } from "@servyn/domain-catalog";
import { asOrderId } from "@servyn/core";
import { LeaveOrderReviewClient } from "@/components/review/LeaveOrderReviewClient";

export const metadata: Metadata = {
  title: "Review your order — Servyn",
  robots: { index: false, follow: false },
};

export default async function OrderReviewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const session = await getCurrentIdentity();
  if (!session) redirect(`/sign-in?returnTo=/orders/${id}/review`);

  const db = getDb();
  const commerceRepo = createCommerceRepository(db);
  const reviewsRepo = createReviewsRepository(db);

  const order = await commerceRepo.findOrderById(asOrderId(id)).catch(() => null);
  if (!order || String(order.customerId) !== session.identity.user.id) {
    notFound();
  }

  // Guard: must be delivered
  if (order.status !== "delivered") {
    redirect(`/orders/${id}`);
  }

  // Guard: no prior review
  const existingReview = await reviewsRepo.findReviewByOrderId(asOrderId(id)).catch(() => null);
  if (existingReview) {
    redirect(`/orders/${id}`);
  }

  // Resolve first item title for the form placeholder
  const orderItems = await commerceRepo.findOrderItemsByOrderId(order.id);
  let productTitle = "your order";
  if (orderItems[0]?.productId) {
    try {
      const productRepo = createProductRepository(db);
      const product = await productRepo.findProductById(String(orderItems[0].productId));
      if (product?.title) productTitle = product.title;
    } catch {
      // fall back to generic title
    }
  }

  return (
    <div className="mx-auto max-w-[640px] px-4 py-8 sm:px-6">
      <Link
        href={`/orders/${id}`}
        className="mb-6 inline-flex items-center gap-1.5 text-[13px] font-semibold text-ink-2 hover:text-ink"
      >
        <ChevronLeft className="size-4" aria-hidden="true" />
        Back to order
      </Link>

      <div className="rounded-lg border border-line bg-surface p-6 shadow-soft sm:p-8">
        <h1 className="font-serif text-[clamp(1.2rem,3vw,1.6rem)] font-semibold text-ink">
          Review your order
        </h1>
        <p className="mt-1 text-[13.5px] text-ink-2">{productTitle}</p>

        <div className="mt-6">
          <LeaveOrderReviewClient orderId={id} productTitle={productTitle} />
        </div>
      </div>
    </div>
  );
}
