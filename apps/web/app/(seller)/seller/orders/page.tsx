import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { getDb } from "@servyn/db";
import { createCommerceRepository } from "@servyn/domain-commerce";
import { asUserId } from "@servyn/core";
import { SellerOrdersClient } from "@/components/seller/SellerOrdersClient";
import { buildOrderDtos } from "@/lib/order-status";

export const metadata: Metadata = {
  title: "Orders — Servyn Seller",
  robots: { index: false, follow: false },
};

async function SellerOrdersContent() {
  const gate = await requireRole("seller", { returnTo: "/seller/orders" });
  if (!gate.allowed) redirect("/seller");

  const db = getDb();
  const commerceRepo = createCommerceRepository(db);
  const userId = asUserId(gate.session.identity.user.id);

  const allOrders = await commerceRepo.findOrdersBySellerId(userId);
  const orderDtos = await buildOrderDtos(db, allOrders, {
    includeCustomerDisplayName: true,
  });

  return <SellerOrdersClient orders={orderDtos} />;
}

export default function SellerOrdersPage() {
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
      <SellerOrdersContent />
    </Suspense>
  );
}
