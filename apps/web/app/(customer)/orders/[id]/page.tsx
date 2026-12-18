import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { getCurrentIdentity } from "@/lib/auth";
import { getDb } from "@servyn/db";
import { createCommerceRepository } from "@servyn/domain-commerce";
import { createReviewsRepository } from "@servyn/domain-reviews";
import { asOrderId } from "@servyn/core";
import { OrderDetailClient } from "@/components/orders/OrderDetailClient";
import { buildOrderDto } from "@/lib/order-status";
import { reconcileOrderPaymentIntent } from "@/lib/stripe-reconcile";

export const metadata: Metadata = {
  title: "Order detail — Servyn",
  robots: { index: false, follow: false },
};

async function OrderDetailContent({ id }: { id: string }) {
  const session = await getCurrentIdentity();
  if (!session) redirect(`/sign-in?returnTo=/orders/${id}`);

  const db = getDb();
  const commerceRepo = createCommerceRepository(db);
  const reviewsRepo = createReviewsRepository(db);

  let order = await commerceRepo.findOrderById(asOrderId(id)).catch(() => null);
  if (!order || String(order.customerId) !== session.identity.user.id) {
    notFound();
  }
  if (order.status === "pending" && order.paymentIntentId) {
    const reconciled = await reconcileOrderPaymentIntent(id, db);
    if (reconciled) {
      const refreshed = await commerceRepo.findOrderById(asOrderId(id)).catch(() => null);
      if (refreshed) order = refreshed;
    }
  }

  const [orderDto, existingReview] = await Promise.all([
    buildOrderDto(db, order, { includePaymentState: true }),
    order.status === "delivered"
      ? reviewsRepo.findReviewByOrderId(asOrderId(id)).catch(() => null)
      : Promise.resolve(null),
  ]);

  return (
    <OrderDetailClient
      order={orderDto}
      currentUserId={session.identity.user.id}
      hasReview={existingReview !== null}
      existingReview={
        existingReview
          ? { rating: existingReview.rating, body: existingReview.body }
          : null
      }
      paymentState={orderDto.paymentState ?? null}
    />
  );
}

export default async function OrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <div>
      <Link
        href="/orders"
        className="mb-5 inline-flex items-center gap-1.5 text-[13px] font-semibold text-ink-2 hover:text-ink"
      >
        <ChevronLeft className="size-4" aria-hidden="true" />
        Back to orders
      </Link>
      <Suspense
        fallback={
          <div className="space-y-5">
            <div className="h-8 w-48 animate-pulse rounded bg-line" />
            <div className="h-64 animate-pulse rounded-lg bg-surface" />
          </div>
        }
      >
        <OrderDetailContent id={id} />
      </Suspense>
    </div>
  );
}
