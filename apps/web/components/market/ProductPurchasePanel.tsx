"use client";
import * as React from "react";
import Link from "next/link";
import { Boxes, Check, Minus, Plus, ShoppingBag } from "lucide-react";
import type { ProductBulkOptions } from "@servyn/shared";
import { useCart } from "@/components/home/CartProvider";
import { BackInStockPopover } from "@/components/market/BackInStockPopover";
import { BulkEnquiryDialog } from "@/components/market/BulkEnquiryDialog";
import { BulkTierPopover } from "@/components/market/BulkTierPopover";
import { ProtectedPaymentNote } from "@/components/market/ProtectedPaymentNote";
import { formatPence } from "@/lib/format-pence";
import { cn } from "@/lib/utils";

export interface ProductPurchasePanelProps {
  productId: string | null;
  slug: string;
  categorySlug: string;
  title: string;
  image: string | null;
  sellerName: string | null;
  priceMinorRetail: number;
  bulkOptions: ProductBulkOptions;
  stock: number;
  isSample?: boolean;
}

/**
 * Retail/bulk purchase panel for the product detail page (U24).
 * Mode toggle + tier-aware quantity stepper + snapshot add-to-basket; totals are
 * summed in integer pence and formatted once via formatPence.
 */
export function ProductPurchasePanel({
  productId,
  slug,
  categorySlug,
  title,
  image,
  sellerName,
  priceMinorRetail,
  bulkOptions,
  stock,
  isSample = false,
}: ProductPurchasePanelProps) {
  const { addToCart, openCart } = useCart();
  const hasBulk = bulkOptions.length > 0;
  const lowestTier = bulkOptions[0] ?? null;
  const [mode, setMode] = React.useState<"retail" | "bulk">("retail");
  const [qty, setQty] = React.useState(1);
  const [added, setAdded] = React.useState(false);

  const effectiveQty = mode === "bulk" && lowestTier ? Math.max(lowestTier.minQty, qty) : qty;
  const activeTier =
    mode === "bulk"
      ? [...bulkOptions]
          .filter((tier) => tier.minQty <= effectiveQty)
          .sort((a, b) => b.minQty - a.minQty)[0] ?? lowestTier
      : null;
  const unitPriceMinor = mode === "bulk" && activeTier ? activeTier.priceMinor : priceMinorRetail;
  const minQty = mode === "bulk" && activeTier ? activeTier.minQty : 1;
  const outOfStock = stock <= 0;
  const productHref = `/market/${encodeURIComponent(categorySlug)}/${encodeURIComponent(slug)}`;

  function handleAddToBasket() {
    addToCart({
      productId: productId ?? slug,
      slug,
      categorySlug,
      title,
      image,
      sellerName,
      vendorArea: null,
      priceMinorRetail,
      priceMinorBulk: activeTier ? activeTier.priceMinor : null,
      bulkMinQty: activeTier ? activeTier.minQty : null,
      mode,
      quantity: effectiveQty,
    });
    setAdded(true);
    window.setTimeout(() => setAdded(false), 1800);
    openCart();
  }

  return (
    <div className="space-y-5 rounded-[22px] border border-line bg-surface p-5 shadow-soft sm:p-7">
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => { setMode("retail"); setQty(1); }}
            className={cn(
              "flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors",
              mode === "retail"
                ? "border-leaf-800 bg-leaf-900 text-cream"
                : "border-line-2 bg-surface-2 text-ink-2",
            )}
          >
            <ShoppingBag className="size-3.5" aria-hidden="true" />
            <span>Retail · {formatPence(priceMinorRetail)}</span>
          </button>
          <button
            type="button"
            onClick={() => { if (hasBulk) { setMode("bulk"); setQty(lowestTier ? lowestTier.minQty : 1); } }}
            disabled={!hasBulk}
            className={cn(
              "flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50",
              mode === "bulk"
                ? "border-leaf-800 bg-leaf-900 text-cream"
                : "border-line-2 bg-surface-2 text-ink-2",
            )}
          >
            <Boxes className="size-3.5" aria-hidden="true" />
            <span>
              {hasBulk && lowestTier
                ? `Bulk (${lowestTier.minQty}+) · ${formatPence(lowestTier.priceMinor)}`
                : "Bulk pricing unavailable"}
            </span>
          </button>
        </div>
        <BulkTierPopover bulkOptions={bulkOptions} />
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-mut">
              Total ({effectiveQty} {effectiveQty === 1 ? "unit" : "units"})
            </p>
            <p className="font-serif text-2xl font-semibold text-ink tabular-nums">
              {formatPence(unitPriceMinor * effectiveQty)}
            </p>
          </div>
          <div className="inline-flex items-center rounded-full border border-line-2 bg-surface-2 p-1">
            <button
              type="button"
              onClick={() => setQty((q) => Math.max(minQty, q - 1))}
              aria-label="Decrease quantity"
              className="flex size-8 cursor-pointer items-center justify-center rounded-full text-ink hover:bg-surface"
            >
              <Minus className="size-3.5" aria-hidden="true" />
            </button>
            <span className="min-w-8 text-center text-sm font-bold text-ink tabular-nums">
              {effectiveQty}
            </span>
            <button
              type="button"
              onClick={() => setQty((q) => q + 1)}
              aria-label="Increase quantity"
              className="flex size-8 cursor-pointer items-center justify-center rounded-full text-ink hover:bg-surface"
            >
              <Plus className="size-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-2.5">
        {isSample ? (
        <p className="mt-4 rounded-xl border border-line bg-surface-2 px-4 py-3 text-[13px] text-mut">
          This is a showcase sample listing and cannot be added to checkout. Browse live seller products on the{" "}
          <Link href="/market" className="font-semibold text-leaf-700 underline underline-offset-2 hover:text-leaf-900">
            African Market
          </Link>
          .
        </p>
      ) : outOfStock ? (
          <BackInStockPopover slug={slug} title={title} />
        ) : (
          <button
            type="button"
            onClick={handleAddToBasket}
            className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-5 py-3.5 text-sm font-bold text-gold-ink shadow-gold hover:brightness-105 active:scale-[0.98]"
          >
            {added ? (
              <>
                <Check className="size-4" aria-hidden="true" />
                <span>Added to basket</span>
              </>
            ) : (
              <>
                <ShoppingBag className="size-4" aria-hidden="true" />
                <span>Add to basket</span>
              </>
            )}
          </button>
        )}
        {productId && (
          <BulkEnquiryDialog
            productId={productId}
            productSlug={slug}
            productTitle={title}
            productHref={productHref}
            minBulkQty={lowestTier ? lowestTier.minQty : null}
          />
        )}
      </div>

      <ProtectedPaymentNote />
    </div>
  );
}
