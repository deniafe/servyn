import { Suspense } from "react";
import { notFound } from "next/navigation";
import { getDb } from "@servyn/db";
import { createCatalogRepository, createProductRepository, productRecordToDto } from "@servyn/domain-catalog";
import { requireRole } from "@/lib/auth";
import { ProductEditorForm } from "@/components/seller/ProductEditorForm";
import type { ProductCategoryOption } from "@/components/seller/ProductEditorForm";
import { ProductStatusBar } from "@/components/seller/ProductStatusBar";

async function EditProductContent({ id }: { id: string }) {
  const gate = await requireRole("seller", {
    returnTo: `/seller/products/${id}`,
  });
  if (!gate.allowed) return null;

  const db = getDb();
  const [record, rawCategories] = await Promise.all([
    createProductRepository(db).findProductById(id),
    createCatalogRepository(db).listCategories("product"),
  ]);

  if (!record || record.listingStatus === "deleted") return notFound();

  // Ownership check
  if (record.sellerId !== (gate.session.identity.user.id as string)) {
    return notFound();
  }

  const product = productRecordToDto(record);
  const categories: ProductCategoryOption[] = rawCategories.map((c) => ({
    id: c.id,
    name: c.name,
    kind: c.kind,
    active: c.active,
  }));

  return (
    <div className="space-y-6">
      <ProductStatusBar product={product} />
      <div className="rounded-[22px] border border-line bg-surface p-6 shadow-soft sm:p-8">
        <ProductEditorForm key={product.id} categories={categories} initialValues={product} />
      </div>
    </div>
  );
}

export default function EditProductPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <span className="inline-block rounded-full border border-gold-300 bg-gold-100 px-3 py-1 text-[11.5px] font-bold text-butter-d">
          Edit product
        </span>
        <h1 className="mt-3 font-serif text-2xl font-semibold text-ink sm:text-3xl">
          Edit listing
        </h1>
      </div>

      <Suspense fallback={<div className="h-64 animate-pulse rounded-[22px] bg-surface" />}>
        <EditProductContentWrapper params={params} />
      </Suspense>
    </div>
  );
}

async function EditProductContentWrapper({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <EditProductContent id={id} />;
}
