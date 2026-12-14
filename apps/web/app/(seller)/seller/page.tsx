import { Suspense } from "react";
import { getDb } from "@servyn/db";
import { createProductRepository, productRecordToDto } from "@servyn/domain-catalog";
import { requireRole } from "@/lib/auth";
import { SellerDashboardHomeClient } from "@/components/seller/SellerDashboardHomeClient";
import type { ProductDto } from "@servyn/shared";

async function SellerDashboardContent() {
  const gate = await requireRole("seller", { returnTo: "/seller" });
  if (!gate.allowed) return null;

  const { identity } = gate.session;
  const vendor = identity.vendorProfile;

  let products: ProductDto[] = [];
  try {
    const records = await createProductRepository(getDb()).listProductsBySellerId(
      identity.user.id as string,
    );
    products = records.map(productRecordToDto);
  } catch {
    // DB not available — render empty state
  }

  return (
    <SellerDashboardHomeClient
      storefrontName={vendor?.businessName ?? "My Seller Storefront"}
      initialProducts={products}
    />
  );
}

export default function SellerDashboardPage() {
  return (
    <Suspense fallback={<div className="h-96 rounded-lg bg-surface" />}>
      <SellerDashboardContent />
    </Suspense>
  );
}
