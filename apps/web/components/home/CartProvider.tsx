"use client";
import * as React from "react";
import { useUser } from "@clerk/nextjs";
import { CartItemListResponseSchema, type CartItemDto } from "@servyn/shared";
import {
  MARKET_PRODUCTS,
  type MarketProduct,
  type PricingMode,
} from "@/lib/mock-market";
import {
  FREE_DELIVERY_THRESHOLD_MINOR,
  STANDARD_DELIVERY_FEE_MINOR,
} from "@/lib/delivery";

/**
 * U24: snapshot-based mini-cart.
 * Lines carry everything needed to render and re-hydrate themselves (title,
 * image, pence unit price, mode, min qty), so real DB products persist across
 * pages and reloads instead of being re-derived from the mock catalogue.
 * All money in the cart is integer pence — floats never touch totals.
 */

export { FREE_DELIVERY_THRESHOLD_MINOR } from "@/lib/delivery";


export interface CartAddInput {
  productId: string;
  slug?: string | null;
  categorySlug?: string | null;
  title: string;
  image?: string | null;
  sellerName?: string | null;
  vendorArea?: string | null;
  priceMinorRetail: number;
  priceMinorBulk?: number | null;
  bulkMinQty?: number | null;
  mode?: PricingMode;
  quantity?: number;
}

export interface CartLineItem {
  key: string;
  productId: string;
  slug: string | null;
  categorySlug: string | null;
  title: string;
  image: string | null;
  sellerName: string | null;
  vendorArea: string | null;
  mode: PricingMode;
  unitPriceMinor: number;
  quantity: number;
  minQty: number;
}

interface CartContextValue {
  items: ReadonlyArray<CartLineItem>;
  cartCount: number;
  subtotalMinor: number;
  deliveryFeeMinor: number;
  totalMinor: number;
  isOpen: boolean;
  openCart: () => void;
  closeCart: () => void;
  addToCart: (input: CartAddInput) => void;
  updateQuantity: (key: string, delta: number) => void;
  removeItem: (key: string) => void;
  clearCart: () => void;
  mergeServerItems: (serverItems: ReadonlyArray<CartItemDto>) => void;
}

function makeLineKey(productId: string, mode: PricingMode): string {
  return `${productId}:${mode}`;
}

/** Builds a snapshot add-input from any MarketProduct-shaped row (DB, live or mock). */
export function cartInputFromMarketProduct(
  product: MarketProduct,
  mode: PricingMode = "retail",
): CartAddInput {
  return {
    productId: product.id,
    slug: product.slug ?? null,
    categorySlug: product.categorySlug ?? null,
    title: product.title,
    image: product.photos?.[0] ?? null,
    sellerName: product.vendor,
    vendorArea: product.vendorArea,
    priceMinorRetail: Math.round(product.retailPrice * 100),
    priceMinorBulk: Math.round(product.bulkPrice * 100),
    bulkMinQty: product.bulkMinQty,
    mode,
  };
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  const { isSignedIn, isLoaded } = useUser();
  const [items, setItems] = React.useState<CartLineItem[]>([]);
  const [isOpen, setIsOpen] = React.useState(false);
  const serverIdsRef = React.useRef<Record<string, string>>({});
  const itemsRef = React.useRef<CartLineItem[]>(items);
  const syncedRef = React.useRef(false);

  React.useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  const mergeServerItems = React.useCallback((serverItems: ReadonlyArray<CartItemDto>) => {
    for (const srv of serverItems) {
      const mode: PricingMode = srv.isBulk ? "bulk" : "retail";
      serverIdsRef.current[makeLineKey(srv.productId, mode)] = srv.id;
    }
    setItems((prev) => {
      const merged = new Map<string, CartLineItem>();
      for (const local of prev) {
        merged.set(local.key, local);
      }
      for (const srv of serverItems) {
        const mode: PricingMode = srv.isBulk ? "bulk" : "retail";
        const key = makeLineKey(srv.productId, mode);
        const existing = merged.get(key);
        if (existing) {
          merged.set(key, {
            ...existing,
            unitPriceMinor: srv.unitPriceMinor,
            title: srv.snapshot.title,
            image: srv.snapshot.image ?? existing.image,
            sellerName: srv.snapshot.sellerName ?? existing.sellerName,
          });
        } else {
          merged.set(key, {
            key,
            productId: srv.productId,
            slug: srv.snapshot.slug ?? null,
            categorySlug: srv.snapshot.categorySlug ?? null,
            title: srv.snapshot.title,
            image: srv.snapshot.image ?? null,
            sellerName: srv.snapshot.sellerName ?? null,
            vendorArea: null,
            mode,
            unitPriceMinor: srv.unitPriceMinor,
            quantity: srv.qty,
            minQty: 1,
          });
        }
      }
      return Array.from(merged.values());
    });
  }, []);

  React.useEffect(() => {
    const cartParam = new URLSearchParams(window.location.search).get("cart");
    if (cartParam !== "open") return;
    const frameId = window.requestAnimationFrame(() => {
      if (itemsRef.current.length === 0) {
        const shea = MARKET_PRODUCTS.find((p) => p.id === "shea");
        if (shea) {
          const seeded = cartInputFromMarketProduct(shea, "retail");
          setItems([
            {
              key: makeLineKey(seeded.productId, "retail"),
              productId: seeded.productId,
              slug: seeded.slug ?? null,
              categorySlug: seeded.categorySlug ?? null,
              title: seeded.title,
              image: seeded.image ?? null,
              sellerName: seeded.sellerName ?? null,
              vendorArea: seeded.vendorArea ?? null,
              mode: "retail",
              unitPriceMinor: seeded.priceMinorRetail,
              quantity: 1,
              minQty: 1,
            },
          ]);
        }
      }
      setIsOpen(true);
    });
    return () => window.cancelAnimationFrame(frameId);
  }, []);

  React.useEffect(() => {
    if (!isLoaded) return;
    if (!isSignedIn) {
      syncedRef.current = false;
      serverIdsRef.current = {};
      return;
    }
    if (syncedRef.current) return;
    syncedRef.current = true;
    let cancelled = false;

    async function hydrateFromServer() {
      try {
        const res = await fetch("/api/v1/cart/items");
        const raw: unknown = await res.json();
        const parsed = CartItemListResponseSchema.safeParse(raw);
        if (!parsed.success || !parsed.data.ok || cancelled) return;

        const serverItems = parsed.data.data.items;
        const serverKeys = new Set(
          serverItems.map((srv) => makeLineKey(srv.productId, srv.isBulk ? "bulk" : "retail")),
        );
        mergeServerItems(serverItems);

        for (const local of itemsRef.current) {
          if (!serverKeys.has(local.key)) {
            const postRes = await fetch("/api/v1/cart/items", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                productId: local.productId,
                qty: local.quantity,
                isBulk: local.mode === "bulk",
                unitPriceMinor: local.unitPriceMinor,
                snapshot: {
                  title: local.title,
                  image: local.image,
                  sellerName: local.sellerName,
                  slug: local.slug,
                  categorySlug: local.categorySlug,
                },
              }),
            }).catch(() => null);
            if (postRes?.ok) {
              const postData = (await postRes.json().catch(() => null)) as {
                ok?: boolean;
                data?: { item?: CartItemDto };
              } | null;
              if (postData?.ok && postData.data?.item) {
                serverIdsRef.current[local.key] = postData.data.item.id;
              }
            }
          }
        }
      } catch {
        // Ignore transient network errors during cart hydration
      }
    }

    void hydrateFromServer();
    return () => {
      cancelled = true;
    };
  }, [isLoaded, isSignedIn, mergeServerItems]);

  const addToCart = React.useCallback(
    (input: CartAddInput) => {
      const mode: PricingMode = input.mode === "bulk" ? "bulk" : "retail";
      const minQty = mode === "bulk" && input.bulkMinQty ? Math.max(1, input.bulkMinQty) : 1;
      const addQty =
        typeof input.quantity === "number" && Number.isFinite(input.quantity) && input.quantity >= 1
          ? Math.max(minQty, Math.floor(input.quantity))
          : minQty;
      const unitPriceMinor =
        mode === "bulk" && typeof input.priceMinorBulk === "number" && input.priceMinorBulk > 0
          ? input.priceMinorBulk
          : input.priceMinorRetail;
      const key = makeLineKey(input.productId, mode);
      const existing = itemsRef.current.find((item) => item.key === key);
      const nextQty = existing ? existing.quantity + addQty : addQty;

      setItems((prev) => {
        const prevExisting = prev.find((item) => item.key === key);
        if (prevExisting) {
          return prev.map((item) =>
            item.key === key
              ? { ...item, quantity: item.quantity + addQty, unitPriceMinor }
              : item,
          );
        }
        return [
          ...prev,
          {
            key,
            productId: input.productId,
            slug: input.slug ?? null,
            categorySlug: input.categorySlug ?? null,
            title: input.title,
            image: input.image ?? null,
            sellerName: input.sellerName ?? null,
            vendorArea: input.vendorArea ?? null,
            mode,
            unitPriceMinor,
            quantity: addQty,
            minQty,
          },
        ];
      });

      if (isSignedIn) {
        void fetch("/api/v1/cart/items", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            productId: input.productId,
            qty: nextQty,
            isBulk: mode === "bulk",
            unitPriceMinor,
            snapshot: {
              title: input.title,
              image: input.image ?? null,
              sellerName: input.sellerName ?? null,
              slug: input.slug ?? null,
              categorySlug: input.categorySlug ?? null,
            },
          }),
        })
          .then((res) => (res.ok ? res.json() : null))
          .then((data: { ok?: boolean; data?: { item?: CartItemDto } } | null) => {
            if (data?.ok && data.data?.item) {
              serverIdsRef.current[key] = data.data.item.id;
            }
          })
          .catch(() => {});
      }
    },
    [isSignedIn],
  );

  const updateQuantity = React.useCallback(
    (key: string, delta: number) => {
      const existing = itemsRef.current.find((item) => item.key === key);
      const nextQty = existing ? Math.max(existing.minQty, existing.quantity + delta) : null;

      setItems((prev) =>
        prev
          .map((item) =>
            item.key === key
              ? { ...item, quantity: Math.max(item.minQty, item.quantity + delta) }
              : item,
          )
          .filter((item) => item.quantity > 0),
      );

      if (isSignedIn && nextQty !== null) {
        const serverId = serverIdsRef.current[key];
        if (serverId) {
          void fetch(`/api/v1/cart/items/${encodeURIComponent(serverId)}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ qty: nextQty }),
          }).catch(() => {});
        }
      }
    },
    [isSignedIn],
  );

  const removeItem = React.useCallback(
    (key: string) => {
      setItems((prev) => prev.filter((item) => item.key !== key));
      if (isSignedIn) {
        const serverId = serverIdsRef.current[key];
        if (serverId) {
          delete serverIdsRef.current[key];
          void fetch(`/api/v1/cart/items/${encodeURIComponent(serverId)}`, {
            method: "DELETE",
          }).catch(() => {});
        }
      }
    },
    [isSignedIn],
  );

  const clearCart = React.useCallback(() => {
    setItems([]);
    serverIdsRef.current = {};
    if (isSignedIn) {
      void fetch("/api/v1/cart", { method: "DELETE" }).catch(() => {});
    }
  }, [isSignedIn]);

  const openCart = React.useCallback(() => setIsOpen(true), []);
  const closeCart = React.useCallback(() => setIsOpen(false), []);

  const cartCount = items.reduce((sum, item) => sum + item.quantity, 0);
  const subtotalMinor = items.reduce(
    (sum, item) => sum + item.unitPriceMinor * item.quantity,
    0,
  );
  const deliveryFeeMinor =
    subtotalMinor === 0 || subtotalMinor >= FREE_DELIVERY_THRESHOLD_MINOR
      ? 0
      : STANDARD_DELIVERY_FEE_MINOR;
  const totalMinor = subtotalMinor + deliveryFeeMinor;

  return (
    <CartContext.Provider
      value={{
        items,
        cartCount,
        subtotalMinor,
        deliveryFeeMinor,
        totalMinor,
        isOpen,
        openCart,
        closeCart,
        addToCart,
        updateQuantity,
        removeItem,
        clearCart,
        mergeServerItems,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

const CartContext = React.createContext<CartContextValue | null>(null);

export function useCart(): CartContextValue {
  const ctx = React.useContext(CartContext);
  if (!ctx) {
    return {
      items: [],
      cartCount: 0,
      subtotalMinor: 0,
      deliveryFeeMinor: 0,
      totalMinor: 0,
      isOpen: false,
      openCart: () => {},
      closeCart: () => {},
      addToCart: () => {},
      updateQuantity: () => {},
      removeItem: () => {},
      clearCart: () => {},
      mergeServerItems: () => {},
    };
  }
  return ctx;
}
