import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { getDb } from "@servyn/db";
import { createCommerceRepository } from "@servyn/domain-commerce";
import { createIdentityRepository } from "@servyn/domain-identity";
import { asOrderId, asUserId } from "@servyn/core";
import { SellerOrderDetailClient } from "@/components/seller/SellerOrderDetailClient";
import { maskPartyDisplayName } from "@servyn/shared";
import { buildOrderDto } from "@/lib/order-status";
import { reconcileOrderPaymentIntent } from "@/lib/stripe-reconcile";

export const metadata: Metadata = {
  title: "Order detail — Servyn Seller",
  robots: { index: false, follow: false },
};

async function SellerOrderDetailContent({ id }: { id: string }) {
  const gate = await requireRole("seller", { returnTo: `/seller/orders/${id}` });
  if (!gate.allowed) redirect("/seller");

  const db = getDb();
  const commerceRepo = createCommerceRepository(db);
  const identityRepo = createIdentityRepository(db);
  const userId = asUserId(gate.session.identity.user.id);

  let order = await commerceRepo.findOrderById(asOrderId(id)).catch(() => null);
  if (!order || String(order.sellerId) !== String(userId)) {
    notFound();
  }
  if (order.status === "pending" && order.paymentIntentId) {
    const reconciled = await reconcileOrderPaymentIntent(id, db);
    if (reconciled) {
      const refreshed = await commerceRepo.findOrderById(asOrderId(id)).catch(() => null);
      if (refreshed) order = refreshed;
    }
  }

  // Privacy-safe customer display name: first name + last initial, never email
  const customerProfile = await identityRepo
    .findCustomerProfileByUserId(order.customerId)
    .catch(() => null);
  const customerDisplayName = maskPartyDisplayName(customerProfile?.displayName, "Customer");

  const orderDto = await buildOrderDto(db, order, { includePaymentState: true });

  return (
    <SellerOrderDetailClient
      order={orderDto}
      currentUserId={gate.session.identity.user.id}
      customerDisplayName={customerDisplayName}
      paymentState={orderDto.paymentState ?? null}
    />
  );
}

export default async function SellerOrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <div>
      <Link
        href="/seller/orders"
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
        <SellerOrderDetailContent id={id} />
      </Suspense>
    </div>
  );
}
