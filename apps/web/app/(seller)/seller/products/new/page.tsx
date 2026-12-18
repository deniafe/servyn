import { Suspense } from "react";
import { getDb } from "@servyn/db";
import { createCatalogRepository } from "@servyn/domain-catalog";
import { requireRole } from "@/lib/auth";
import { ProductEditorForm } from "@/components/seller/ProductEditorForm";
import type { ProductCategoryOption } from "@/components/seller/ProductEditorForm";

async function NewProductContent() {
  const gate = await requireRole("seller", {
    returnTo: "/seller/products/new",
  });
  if (!gate.allowed) return null;

  const rawCategories = await createCatalogRepository(getDb()).listCategories("product");
  const categories: ProductCategoryOption[] = rawCategories.map((c) => ({
    id: c.id,
    name: c.name,
    kind: c.kind,
    active: c.active,
  }));

  return <ProductEditorForm key="new" categories={categories} />;
}

export default function NewProductPage() {
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <span className="inline-block rounded-full border border-gold-300 bg-gold-100 px-3 py-1 text-[11.5px] font-bold text-butter-d">
          New product
        </span>
        <h1 className="mt-3 font-serif text-2xl font-semibold text-ink sm:text-3xl">
          Add a product listing
        </h1>
        <p className="mt-1 text-sm text-mut">
          Your product will be saved as a draft until you publish it.
        </p>
      </div>

      <div className="rounded-[22px] border border-line bg-surface p-6 shadow-soft sm:p-8">
        <Suspense fallback={<div className="h-64 animate-pulse rounded-lg bg-surface-2" />}>
          <NewProductContent />
        </Suspense>
      </div>
    </div>
  );
}
