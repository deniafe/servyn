import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { getCurrentIdentity } from "@/lib/auth";
import { getDb } from "@servyn/db";
import { createCommerceRepository } from "@servyn/domain-commerce";
import { createProductRepository } from "@servyn/domain-catalog";
import { asOrderId } from "@servyn/core";
import { OrderConfirmationClient } from "@/components/orders/OrderConfirmationClient";
import { reconcileOrderPaymentIntent } from "@/lib/stripe-reconcile";
import type { OrderDto } from "@servyn/shared";

export const metadata: Metadata = {
  title: "Order confirmed — Servyn",
  robots: { index: false, follow: false },
};

async function ConfirmationContent({ id }: { id: string }) {
  const session = await getCurrentIdentity();
  if (!session) {
    redirect(`/sign-in?returnTo=/orders/${id}/confirmation`);
  }

  const db = getDb();
  const commerceRepo = createCommerceRepository(db);
  const productRepo = createProductRepository(db);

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

  const rawItems = await commerceRepo.findOrderItemsByOrderId(order.id);
  const items = await Promise.all(
    rawItems.map(async (item) => {
      const product = await productRepo.findProductById(String(item.productId)).catch(() => null);
      return {
        id: String(item.id),
        productId: String(item.productId),
        qty: item.qty,
        unitPriceMinor: item.unitPrice.amountMinor,
        isBulk: item.isBulk,
        title: product?.title ?? "Product",
        image: product?.images?.[0]?.url ?? null,
        createdAt: item.createdAt.toISOString(),
      };
    }),
  );

  const orderDto: OrderDto = {
    id: String(order.id),
    customerId: String(order.customerId),
    sellerId: String(order.sellerId),
    status: order.status,
    totalMinor: order.total.amountMinor,
    deliveryMinor: order.delivery.deliveryMinor ?? 0,
    deliveryMethod: order.delivery.deliveryMethod ?? "standard",
    delivery: {
      fullName: order.delivery.fullName,
      addressLine1: order.delivery.addressLine1,
      addressLine2: order.delivery.addressLine2,
      city: order.delivery.city,
      postcode: order.delivery.postcode,
      country: order.delivery.country,
      phone: order.delivery.phone,
    },
    items,
    statusHistory: order.delivery.statusHistory ?? [],
    createdAt: order.createdAt.toISOString(),
    updatedAt: order.updatedAt.toISOString(),
  };

  return <OrderConfirmationClient order={orderDto} />;
}

export default async function OrderConfirmationPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <div className="mx-auto max-w-[1240px] px-6 py-10 max-[720px]:px-4">
      <Suspense
        fallback={<div className="mx-auto h-64 max-w-[600px] animate-pulse rounded-lg bg-surface" />}
      >
        <ConfirmationContent id={id} />
      </Suspense>
    </div>
  );
}
