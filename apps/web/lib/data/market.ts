import { cache } from "react";
import {
  MARKET_CATEGORIES,
  MARKET_PRODUCTS,
  type MarketCategory,
  type MarketProduct,
  type MarketProductId,
} from "@/lib/mock-market";
import { simulateLatency } from "@/lib/data/simulate";
import { getMarketCategories as getDbMarketCategories } from "@/lib/data/taxonomy";

export type {
  MarketCategory,
  MarketProduct,
  MarketProductId,
  PricingMode,
} from "@/lib/mock-market";

export {
  formatGBP,
  FREE_DELIVERY_THRESHOLD,
  MARKET_CATEGORIES,
  STANDARD_DELIVERY_FEE,
} from "@/lib/mock-market";

/**
 * Market categories for storefront filtering.
 * Reads from the canonical taxonomy (DB), falling back to the mock
 * MARKET_CATEGORIES when the DB is unavailable.
 */
export const getMarketCategories = cache(
  async (): Promise<ReadonlyArray<"All" | MarketCategory>> => {
    try {
      const dbCats = await getDbMarketCategories();
      if (dbCats.length > 0) {
        return ["All", ...dbCats.map((c) => c.label as MarketCategory)];
      }
    } catch {
      // DB not available — fall back to mock categories below.
    }
    await simulateLatency(120, 200);
    return MARKET_CATEGORIES;
  },
);

/** Every market product, in seed order. */
export const listMarketProducts = cache(async (): Promise<ReadonlyArray<MarketProduct>> => {
  await simulateLatency(260, 420);
  return MARKET_PRODUCTS;
});

/** Featured market products surfaced on the homepage African Market strip. */
export const getFeaturedMarketProducts = cache(async (): Promise<ReadonlyArray<MarketProduct>> => {
  await simulateLatency(240, 380);
  const featuredIds: ReadonlyArray<MarketProductId> = ["ankara", "shea", "jollof", "soap"];
  return featuredIds
    .map((id) => MARKET_PRODUCTS.find((product) => product.id === id))
    .filter((product): product is MarketProduct => Boolean(product));
});

/** Total product count — used by the homepage "African Market" card. */
export const getMarketProductCount = cache(async (): Promise<number> => {
  await simulateLatency(120, 200);
  return MARKET_PRODUCTS.length;
});
