import type { Metadata } from "next";
import { Suspense } from "react";
import { requireRole } from "@/lib/auth";
import { getDb } from "@servyn/db";
import { createCommerceRepository } from "@servyn/domain-commerce";
import { createProductRepository } from "@servyn/domain-catalog";
import { createIdentityRepository } from "@servyn/domain-identity";
import { asUserId } from "@servyn/core";
import { SellerEnquiriesClient } from "@/components/seller/SellerEnquiriesClient";
import { maskCustomerFirstName, type BulkEnquiryDto } from "@servyn/shared";

export const metadata: Metadata = {
  title: "Bulk enquiries — Servyn Seller",
  robots: { index: false, follow: false },
};

async function SellerEnquiriesContent() {
  const gate = await requireRole("seller", { returnTo: "/seller/enquiries" });
  if (!gate.allowed) return null;

  const db = getDb();
  const commerceRepo = createCommerceRepository(db);
  const productRepo = createProductRepository(db);
  const identityRepo = createIdentityRepository(db);
  const sellerId = asUserId(gate.session.identity.user.id);

  const rawEnquiries = await commerceRepo
    .findBulkEnquiriesBySellerId(sellerId)
    .catch(() => []);

  const enquiries: BulkEnquiryDto[] = await Promise.all(
    rawEnquiries.map(async (enq) => {
      const [product, customer] = await Promise.all([
        productRepo.findProductById(String(enq.productId)).catch(() => null),
        identityRepo.findUserById(enq.customerId).catch(() => null),
      ]);
      const quoteLines = enq.quoteLines ?? null;
      const quoteTotalMinor = quoteLines
        ? quoteLines.reduce((s, l) => s + l.unitPriceMinor * l.quantity, 0)
        : null;
      return {
        id: String(enq.id),
        productId: String(enq.productId),
        productTitle: product?.title ?? "Product",
        productSlug: product?.slug ?? String(enq.productId),
        productImage: product?.images?.[0]?.url ?? null,
        customerId: String(enq.customerId),
        customerDisplayName: maskCustomerFirstName(customer?.email),
        sellerId: String(enq.sellerId),
        state: enq.state,
        request: enq.request,
        quoteLines,
        quoteTotalMinor,
        createdAt: enq.createdAt.toISOString(),
        updatedAt: enq.updatedAt.toISOString(),
      };
    }),
  );

  return (
    <div>
      <div className="mb-7">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-gold-600">
          Seller dashboard
        </p>
        <h1 className="mt-1.5 font-serif text-[clamp(1.4rem,2.5vw,1.9rem)] font-semibold leading-[1.15] tracking-[-0.02em] text-ink">
          Bulk enquiries
        </h1>
        <p className="mt-2 text-[14px] text-mut">
          Manage inbound bulk order enquiries from customers.
        </p>
      </div>

      <SellerEnquiriesClient enquiries={enquiries} />
    </div>
  );
}

export default function SellerEnquiriesPage() {
  return (
    <Suspense
      fallback={<div className="h-64 animate-pulse rounded-lg bg-surface" />}
    >
      <SellerEnquiriesContent />
    </Suspense>
  );
}
