import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentIdentity } from "@/lib/auth";
import { getDb } from "@servyn/db";
import { createAddressRepository } from "@servyn/domain-identity";
import { createCommerceRepository } from "@servyn/domain-commerce";
import { createProductRepository } from "@servyn/domain-catalog";
import { asOrderId, asUserId } from "@servyn/core";
import { CheckoutClient } from "@/components/checkout/CheckoutClient";
import type { OrderDto } from "@servyn/shared";

export const metadata: Metadata = {
  title: "Checkout — Servyn",
  robots: { index: false, follow: false },
};

async function CheckoutContent({ orderId }: { orderId?: string }) {
  const session = await getCurrentIdentity();
  if (!session) {
    const returnTo = orderId ? `/checkout?orderId=${encodeURIComponent(orderId)}` : "/checkout";
    redirect(`/sign-in?returnTo=${encodeURIComponent(returnTo)}`);
  }

  const db = getDb();
  const addrRepo = createAddressRepository(db);
  const addresses = await addrRepo
    .findAddressesByUserId(asUserId(session.identity.user.id))
    .catch(() => []);

  let initialOrder: OrderDto | null = null;
  if (orderId) {
    const commerceRepo = createCommerceRepository(db);
    const productRepo = createProductRepository(db);
    const order = await commerceRepo.findOrderById(asOrderId(orderId)).catch(() => null);
    if (
      order &&
      String(order.customerId) === session.identity.user.id &&
      order.status === "pending"
    ) {
      const rawItems = await commerceRepo.findOrderItemsByOrderId(order.id);
      const items = await Promise.all(
        rawItems.map(async (item) => {
          const product = await productRepo
            .findProductById(String(item.productId))
            .catch(() => null);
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
      initialOrder = {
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
    }
  }

  return <CheckoutClient initialAddresses={addresses} initialOrder={initialOrder} />;
}

export default async function CheckoutPage({
  searchParams,
}: {
  searchParams: Promise<{ orderId?: string }>;
}) {
  const { orderId } = await searchParams;
  return (
    <div className="mx-auto max-w-[1240px] px-6 py-10 max-[720px]:px-4">
      <Suspense
        fallback={<div className="h-64 animate-pulse rounded-lg bg-surface" />}
      >
        <CheckoutContent orderId={orderId} />
      </Suspense>
    </div>
  );
}
