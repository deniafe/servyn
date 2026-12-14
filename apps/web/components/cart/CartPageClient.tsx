"use client";
import * as React from "react";
import Link from "next/link";
import { Minus, Plus, ShoppingCart, Trash2 } from "lucide-react";
import { useCart } from "@/components/home/CartProvider";
import {
  FREE_DELIVERY_THRESHOLD_MINOR,
  STANDARD_DELIVERY_FEE_MINOR,
  computeDeliveryFee,
} from "@/lib/delivery";
import { MarketProductIllustration } from "@/components/market/MarketProductIllustration";
import { formatPence } from "@/lib/format-pence";
import { MARKET_PRODUCTS, type MarketProductId } from "@/lib/mock-market";
import { useUser } from "@clerk/nextjs";
import { CartSignInPrompt } from "@/components/cart/CartSignInPrompt";

function illustrationIdFor(productId: string): MarketProductId {
  return MARKET_PRODUCTS.find((p) => p.id === productId)?.id ?? "shea";
}

export function CartPageClient() {
  const { isSignedIn, isLoaded } = useUser();
  const { items, updateQuantity, removeItem, clearCart } = useCart();

  function handleUpdateQty(item: (typeof items)[number], delta: number) {
    updateQuantity(item.key, delta);
  }

  function handleRemove(item: (typeof items)[number]) {
    removeItem(item.key);
  }

  function handleClear() {
    clearCart();
  }

  const subtotalMinor = items.reduce((s, i) => s + i.unitPriceMinor * i.quantity, 0);
  const deliveryFeeMinor = computeDeliveryFee(subtotalMinor, "standard");
  const totalMinor = subtotalMinor + deliveryFeeMinor;
  const remainingForFree = Math.max(0, FREE_DELIVERY_THRESHOLD_MINOR - subtotalMinor);

  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center">
        <span className="mb-4 flex size-16 items-center justify-center rounded-full bg-surface-2 text-mut">
          <ShoppingCart className="size-7" aria-hidden="true" />
        </span>
        <h2 className="font-serif text-[22px] font-semibold text-ink">Your basket is empty</h2>
        <p className="mt-2 max-w-[32ch] text-[14px] text-mut">
          Add authentic fabrics, skincare, and pantry staples from local sellers.
        </p>
        <Link
          href="/market"
          className="mt-6 rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-6 py-3 text-[14px] font-semibold text-gold-ink shadow-gold"
        >
          Browse The Market
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1100px]">
      <div className="mb-7">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-gold-600">
          Your basket
        </p>
        <h1 className="mt-1.5 font-serif text-[clamp(1.5rem,2.5vw,2rem)] font-semibold leading-[1.15] tracking-[-0.02em] text-ink">
          Review your items
        </h1>
      </div>

      {isLoaded && !isSignedIn && <CartSignInPrompt />}

      <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
        {/* Item list */}
        <div className="flex-1">
          <div className="rounded-lg border border-line bg-surface shadow-soft">
            <ul className="divide-y divide-line">
              {items.map((item) => (
                <li
                  key={item.key}
                  className="flex items-center gap-4 p-4 first:rounded-t-lg last:rounded-b-lg"
                >
                  {/* Thumbnail */}
                  <div className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-[12px] border border-line bg-linear-to-br from-gold-50 via-gold-100/70 to-butter/85 p-1">
                    {item.image ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={item.image}
                        alt={item.title}
                        className="size-full object-cover"
                        onError={(e) => {
                          (e.currentTarget as HTMLImageElement).style.display = "none";
                        }}
                      />
                    ) : (
                      <MarketProductIllustration
                        id={illustrationIdFor(item.productId)}
                        className="max-w-full"
                      />
                    )}
                  </div>

                  {/* Info */}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="truncate text-[14px] font-semibold text-ink">{item.title}</p>
                      {item.mode === "bulk" && (
                        <span className="shrink-0 rounded-full bg-leaf-100 px-2 py-0.5 text-[10px] font-bold text-leaf-800">
                          Bulk
                        </span>
                      )}
                    </div>
                    {item.sellerName && (
                      <p className="mt-0.5 text-[12px] text-mut">{item.sellerName}</p>
                    )}
                    <p className="mt-1 text-[12.5px] font-medium text-ink-2 tabular-nums">
                      {formatPence(item.unitPriceMinor)} each
                    </p>
                  </div>

                  {/* Qty stepper */}
                  <div className="flex items-center gap-2">
                    <div className="inline-flex h-9 items-center rounded-full border border-line-2 bg-surface">
                      <button
                        type="button"
                        onClick={() => handleUpdateQty(item, -1)}
                        aria-label={`Decrease quantity of ${item.title}`}
                        className="flex size-8 cursor-pointer items-center justify-center rounded-full text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink"
                      >
                        <Minus className="size-3.5" strokeWidth={2} />
                      </button>
                      <span className="min-w-6 text-center text-[13px] font-semibold text-ink tabular-nums">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleUpdateQty(item, 1)}
                        aria-label={`Increase quantity of ${item.title}`}
                        className="flex size-8 cursor-pointer items-center justify-center rounded-full text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink"
                      >
                        <Plus className="size-3.5" strokeWidth={2} />
                      </button>
                    </div>
                    <p className="min-w-[64px] text-right text-[13.5px] font-semibold text-ink tabular-nums">
                      {formatPence(item.unitPriceMinor * item.quantity)}
                    </p>
                    <button
                      type="button"
                      onClick={() => handleRemove(item)}
                      aria-label={`Remove ${item.title}`}
                      className="flex size-9 cursor-pointer items-center justify-center rounded-full text-mut transition-colors hover:bg-blush/50 hover:text-danger"
                    >
                      <Trash2 className="size-4" strokeWidth={1.75} />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <button
            type="button"
            onClick={handleClear}
            className="mt-3 text-[12px] text-mut underline-offset-2 hover:text-ink hover:underline"
          >
            Clear basket
          </button>
        </div>

        {/* Order summary sidebar */}
        <div className="w-full lg:w-[320px] lg:shrink-0">
          <div className="rounded-lg border border-line bg-surface p-5 shadow-soft">
            <h2 className="font-serif text-[16px] font-semibold text-ink">Order summary</h2>

            {/* Free delivery progress */}
            {remainingForFree > 0 && (
              <div className="mt-4">
                <div className="mb-1.5 flex items-center justify-between text-[12px]">
                  <span className="text-mut">Add {formatPence(remainingForFree)} for free delivery</span>
                  <span className="font-medium text-leaf-700">
                    {Math.round((subtotalMinor / FREE_DELIVERY_THRESHOLD_MINOR) * 100)}%
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-2">
                  <div
                    className="h-full rounded-full bg-leaf-700 transition-all"
                    style={{
                      width: `${Math.min(100, Math.round((subtotalMinor / FREE_DELIVERY_THRESHOLD_MINOR) * 100))}%`,
                    }}
                  />
                </div>
              </div>
            )}

            <div className="mt-4 flex flex-col gap-2.5 text-[13.5px]">
              <div className="flex items-center justify-between text-mut">
                <span>Subtotal</span>
                <span className="font-medium text-ink-2 tabular-nums">
                  {formatPence(subtotalMinor)}
                </span>
              </div>
              <div className="flex items-center justify-between text-mut">
                <span>Standard delivery</span>
                <span className="font-medium text-ink-2 tabular-nums">
                  {deliveryFeeMinor === 0 ? (
                    <span className="text-leaf-700">Free</span>
                  ) : (
                    formatPence(STANDARD_DELIVERY_FEE_MINOR)
                  )}
                </span>
              </div>
              <div className="mt-1 flex items-baseline justify-between border-t border-line pt-3">
                <span className="text-[15px] font-semibold text-ink">Total</span>
                <span className="font-serif text-[22px] font-bold text-ink tabular-nums">
                  {formatPence(totalMinor)}
                </span>
              </div>
            </div>

            <Link
              href="/checkout"
              className="mt-5 inline-flex w-full items-center justify-center rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-6 py-3.5 text-[14px] font-bold text-gold-ink shadow-gold transition-[filter] hover:brightness-[1.03] active:scale-[0.98]"
            >
              Proceed to checkout
            </Link>
            <p className="mt-3 text-center text-[11.5px] text-mut">
              Protected payment powered by Stripe.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
