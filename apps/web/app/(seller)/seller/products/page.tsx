import { Suspense } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { getDb } from "@servyn/db";
import { createCatalogRepository, createProductRepository, productRecordToDto } from "@servyn/domain-catalog";
import { requireRole } from "@/lib/auth";
import { SellerProductsClient } from "@/components/seller/SellerProductsClient";

async function SellerProductsContent() {
  const gate = await requireRole("seller", { returnTo: "/seller/products" });
  if (!gate.allowed) return null;

  const db = getDb();
  const [productRecords, categoryList] = await Promise.all([
    createProductRepository(db).listProductsBySellerId(
      gate.session.identity.user.id as string,
    ),
    createCatalogRepository(db).listCategories("product"),
  ]);

  const products = productRecords.map(productRecordToDto);
  const categoryMap: Record<string, string> = {};
  for (const cat of categoryList) {
    categoryMap[cat.id] = cat.name;
  }

  return <SellerProductsClient initialProducts={products} categories={categoryMap} />;
}

export default function SellerProductsPage() {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl font-semibold text-ink sm:text-3xl">My products</h1>
          <p className="mt-1 text-sm text-mut">
            Manage your African product listings on the marketplace.
          </p>
        </div>
        <Link
          href="/seller/products/new"
          className="inline-flex items-center gap-2 rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-5 py-2.5 text-sm font-semibold text-gold-ink shadow-gold transition-all hover:brightness-105 active:scale-[0.98]"
        >
          <Plus className="size-4" aria-hidden="true" />
          New product
        </Link>
      </div>

      <Suspense fallback={<div className="h-64 animate-pulse rounded-[22px] bg-surface" />}>
        <SellerProductsContent />
      </Suspense>
    </div>
  );
}
