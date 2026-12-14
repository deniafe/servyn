import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentIdentity } from "@/lib/auth";
import { getDb } from "@servyn/db";
import { createCommerceRepository } from "@servyn/domain-commerce";
import { asUserId } from "@servyn/core";
import { OrdersListClient } from "@/components/orders/OrdersListClient";
import { buildOrderDtos } from "@/lib/order-status";

export const metadata: Metadata = {
  title: "My orders — Servyn",
  robots: { index: false, follow: false },
};

async function OrdersContent() {
  const session = await getCurrentIdentity();
  if (!session) redirect("/sign-in?returnTo=/orders");

  const db = getDb();
  const commerceRepo = createCommerceRepository(db);
  const userId = asUserId(session.identity.user.id);

  const allOrders = await commerceRepo.findOrdersByCustomerId(userId);
  const orderDtos = await buildOrderDtos(db, allOrders);

  return <OrdersListClient orders={orderDtos} />;
}

export default function OrdersPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-20 animate-pulse rounded-lg bg-surface" />
          ))}
        </div>
      }
    >
      <OrdersContent />
    </Suspense>
  );
}
