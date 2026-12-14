import type { Metadata } from "next";
import { Suspense } from "react";
import { requireAuth } from "@/lib/auth";
import { getDb } from "@servyn/db";
import { createCommerceRepository } from "@servyn/domain-commerce";
import { createProductRepository } from "@servyn/domain-catalog";
import { asUserId } from "@servyn/core";
import { EnquiriesListClient } from "@/components/enquiries/EnquiriesListClient";
import type { BulkEnquiryDto } from "@servyn/shared";

export const metadata: Metadata = {
  title: "My enquiries — Servyn",
  robots: { index: false, follow: false },
};

async function EnquiriesContent() {
  const session = await requireAuth();
  const db = getDb();
  const repo = createCommerceRepository(db);
  const productRepo = createProductRepository(db);
  const userId = asUserId(session.identity.user.id);

  const rawEnquiries = await repo.findBulkEnquiriesByCustomerId(userId).catch(() => []);

  const enquiries: BulkEnquiryDto[] = await Promise.all(
    rawEnquiries.map(async (enq) => {
      const product = await productRepo
        .findProductById(String(enq.productId))
        .catch(() => null);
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
    <div className="mx-auto max-w-[860px]">
      <div className="mb-7">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-gold-600">
          Customer account
        </p>
        <h1 className="mt-1.5 font-serif text-[clamp(1.5rem,2.5vw,2rem)] font-semibold leading-[1.15] tracking-[-0.02em] text-ink">
          Bulk enquiries
        </h1>
        <p className="mt-2 text-[14px] text-mut">
          Track bulk order enquiries you&apos;ve submitted to sellers.
        </p>
      </div>

      <EnquiriesListClient enquiries={enquiries} />
    </div>
  );
}

export default function AccountEnquiriesPage() {
  return (
    <Suspense
      fallback={<div className="mx-auto h-64 max-w-[860px] animate-pulse rounded-lg bg-surface" />}
    >
      <EnquiriesContent />
    </Suspense>
  );
}
