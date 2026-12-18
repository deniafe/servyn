"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, Edit, Package, Plus, Trash2 } from "lucide-react";
import type { ProductDto } from "@servyn/shared";
import { ConfirmDeleteProductDialog } from "./ConfirmDeleteProductDialog";
import { SellerCsvUploadDialog } from "./SellerCsvUploadDialog";
import { cn } from "@/lib/utils";

interface Props {
  initialProducts: ProductDto[];
  categories: Record<string, string>; // categoryId → name
}

function StatusPill({ status }: { status: ProductDto["listingStatus"] }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold",
        status === "active" && "bg-mint text-mint-d",
        status === "paused" && "bg-sky text-sky-d",
        status === "draft" && "bg-butter text-butter-d",
        status === "deleted" && "bg-blush text-blush-d",
      )}
    >
      {status.charAt(0).toUpperCase() + status.slice(1)}
    </span>
  );
}

export function SellerProductsClient({ initialProducts, categories }: Props) {
  const router = useRouter();
  const [products, setProducts] = React.useState(initialProducts);
  const [deleteTarget, setDeleteTarget] = React.useState<ProductDto | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const active = products.filter((p) => p.listingStatus === "active").length;
  const draft = products.filter(
    (p) => p.listingStatus === "draft" || p.listingStatus === "paused",
  ).length;
  const lowStockProducts = products.filter(
    (p) => p.listingStatus !== "deleted" && p.stock <= 5,
  );

  async function handleDelete() {
    if (!deleteTarget) return;
    setError(null);

    const res = await fetch(`/api/v1/vendor/products/${deleteTarget.id}`, { method: "DELETE" });
    const json = (await res.json().catch(() => null)) as { ok: boolean; error?: { message?: string } } | null;

    if (!res.ok || !json?.ok) {
      setError(json?.error?.message ?? "Failed to delete product.");
      throw new Error("delete failed");
    }

    setProducts((prev) => prev.filter((p) => p.id !== deleteTarget.id));
    setDeleteTarget(null);
    router.refresh();
  }

  return (
    <div className="space-y-6">
      {/* Stats bar */}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-[22px] border border-line bg-surface p-5 shadow-soft">
          <p className="text-[11px] font-bold uppercase tracking-wider text-mut">Total products</p>
          <p className="mt-1 font-serif text-2xl font-semibold tabular-nums text-ink">
            {products.length}
          </p>
        </div>
        <div className="rounded-[22px] border border-line bg-surface p-5 shadow-soft">
          <p className="text-[11px] font-bold uppercase tracking-wider text-mut">Active</p>
          <p className="mt-1 font-serif text-2xl font-semibold tabular-nums text-leaf-700">
            {active}
          </p>
        </div>
        <div className="rounded-[22px] border border-line bg-surface p-5 shadow-soft">
          <p className="text-[11px] font-bold uppercase tracking-wider text-mut">Draft / Paused</p>
          <p className="mt-1 font-serif text-2xl font-semibold tabular-nums text-ink">
            {draft}
          </p>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-lg bg-blush px-4 py-3 text-sm font-semibold text-blush-d">
          {error}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <SellerCsvUploadDialog
          categories={categories}
          onImported={(created) => setProducts((prev) => [...created, ...prev])}
        />
        {lowStockProducts.length > 0 && (
          <div className="flex items-center gap-2 rounded-full bg-butter px-3.5 py-1.5 text-[12px] font-semibold text-butter-d">
            <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
            <span>
              {lowStockProducts.length} product{lowStockProducts.length === 1 ? "" : "s"} low or out of stock
            </span>
          </div>
        )}
      </div>

      {/* Product list */}
      {products.length === 0 ? (
        <div className="rounded-[22px] border border-line bg-surface p-12 text-center shadow-soft">
          <Package className="mx-auto size-10 text-mut" aria-hidden="true" />
          <h2 className="mt-4 font-serif text-xl font-semibold text-ink">No products yet</h2>
          <p className="mt-2 text-sm text-mut">
            Add your first African product listing to appear in the marketplace.
          </p>
          <Link
            href="/seller/products/new"
            className="mt-5 inline-flex items-center gap-2 rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-5 py-2.5 text-sm font-semibold text-gold-ink shadow-gold hover:brightness-105"
          >
            <Plus className="size-4" aria-hidden="true" />
            Add your first product
          </Link>
        </div>
      ) : (
        <div className="rounded-[22px] border border-line bg-surface shadow-soft">
          <ul className="divide-y divide-line">
            {products.map((product) => (
              <li
                key={product.id}
                className="flex flex-wrap items-center justify-between gap-4 px-6 py-4"
              >
                <div className="flex min-w-0 flex-col gap-1">
                  <p className="truncate font-semibold text-ink">{product.title}</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusPill status={product.listingStatus} />
                    {categories[product.categoryId] && (
                      <span className="rounded-full bg-lav px-2 py-0.5 text-[11px] font-semibold text-lav-d">
                        {categories[product.categoryId]}
                      </span>
                    )}
                    <span className="text-[11px] text-mut">
                      {product.stock} in stock
                    </span>
                    {product.stock === 0 ? (
                      <span className="rounded-full bg-blush px-2 py-0.5 text-[11px] font-bold text-blush-d">
                        Out of stock
                      </span>
                    ) : product.stock <= 5 ? (
                      <span className="rounded-full bg-butter px-2 py-0.5 text-[11px] font-bold text-butter-d">
                        Low stock
                      </span>
                    ) : null}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-serif text-lg font-semibold tabular-nums text-ink">
                    £{(product.priceMinor / 100).toFixed(2)}
                  </span>
                  <Link
                    href={`/seller/products/${product.id}`}
                    className="inline-flex items-center gap-1.5 rounded-full border border-line-2 px-3 py-1.5 text-xs font-semibold text-ink-2 hover:border-leaf-500 hover:bg-leaf-50"
                  >
                    <Edit className="size-3.5" aria-hidden="true" />
                    Edit
                  </Link>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(product)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-line-2 px-3 py-1.5 text-xs font-semibold text-mut hover:border-danger hover:bg-blush hover:text-danger"
                    aria-label={`Delete ${product.title}`}
                  >
                    <Trash2 className="size-3.5" aria-hidden="true" />
                    Delete
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      <ConfirmDeleteProductDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        productTitle={deleteTarget?.title ?? ""}
        onConfirm={handleDelete}
      />
    </div>
  );
}
