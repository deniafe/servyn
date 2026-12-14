import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { desc, eq, getDb, liveListings } from "@servyn/db";
import { createCatalogRepository } from "@servyn/domain-catalog";
import { SiteFooter } from "@/components/home/SiteFooter";
import { SiteHeader } from "@/components/home/SiteHeader";
import { MarketCatalogue } from "@/components/market/MarketCatalogue";
import { MarketWorkspaceSkeleton } from "@/components/ui/skeleton";
import { buildMetadata, SITE_URL } from "@/lib/seo/metadata";
import {
  getMarketCategories,
  listMarketProducts,
  type MarketCategory,
  type PricingMode,
} from "@/lib/data/market";
import {
  getMarketCategories as getDbMarketCategories,
  type ServiceCategoryMeta,
} from "@/lib/data/taxonomy";
import { loadMarketplaceStatsMap } from "@/lib/marketplace-stats";
import type { MarketProduct, MarketProductId } from "@/lib/mock-market";

export const metadata: Metadata = buildMetadata({
  title: "The African Market — Servyn",
  description:
    "Shop retail and wholesale Afro-Caribbean textiles, raw shea butter, pantry spices, and crafts directly from Manchester sellers.",
  canonical: `${SITE_URL}/market`,
  ogType: "website",
});

function parsePricingMode(value: string | string[] | undefined): PricingMode {
  return value === "bulk" ? "bulk" : "retail";
}

function parseCategory(
  value: string | string[] | undefined,
  known: ReadonlyArray<"All" | MarketCategory>,
  dbCategories: ReadonlyArray<ServiceCategoryMeta>,
): "All" | MarketCategory {
  if (typeof value === "string") {
    // Check canonical slug first (new BrowseMenu / /categories links use slugs).
    const bySlug = dbCategories.find((c) => c.slug === value);
    if (bySlug && known.includes(bySlug.label as MarketCategory)) {
      return bySlug.label as MarketCategory;
    }
    // Then check display-name match (legacy links and URL params).
    const match = known.find((cat) => cat.toLowerCase() === value.toLowerCase());
    if (match) return match;
  }
  return "All";
}

async function loadLiveMarketProducts(
  categories: ReadonlyArray<"All" | MarketCategory>,
): Promise<MarketProduct[]> {
  try {
    const db = getDb();
    const [rows, taxonomyRows] = await Promise.all([
      db
        .select()
        .from(liveListings)
        .where(eq(liveListings.kind, "product"))
        .orderBy(desc(liveListings.createdAt)),
      createCatalogRepository(db).listCategories("product"),
    ]);

    const labelById = new Map(taxonomyRows.map((row) => [row.id as string, row.name]));
    const slugById = new Map(taxonomyRows.map((row) => [row.id as string, row.slug]));
    const slugByLabel = new Map(taxonomyRows.map((row) => [row.name, row.slug]));
    const statsMap = await loadMarketplaceStatsMap(rows);

    return rows.map((row, idx) => {
      const stats = statsMap.get(row.id);
      const retailPrice = Number((row.priceMinor / 100).toFixed(2));
      const bulkPrice = Number(((row.bulkPriceMinor ?? row.priceMinor) / 100).toFixed(2));
      const minBulkQty = row.minBulkQty ?? 5;
      const resolvedLabel = row.categoryId ? labelById.get(row.categoryId) : undefined;
      const matchedCategory =
        categories.find((c) => c !== "All" && c === resolvedLabel) ??
        categories.find((c) => c !== "All" && c.toLowerCase() === row.category.toLowerCase()) ??
        resolvedLabel ??
        "Food & Pantry";

      return {
        id: row.id as MarketProductId,
        slug: row.slug,
        categorySlug: (row.categoryId ? slugById.get(row.categoryId) : undefined) ?? slugByLabel.get(row.category) ?? undefined,
        ownerUserId: row.ownerUserId,
        photos: Array.isArray(row.photos) ? row.photos : [],
        stock: row.stock ?? 20,
        unit: row.unit ?? "item",
        vendor: row.ownerName,
        vendorArea: row.area || "Manchester",
        title: row.title,
        name: row.title,
        packSize: `${minBulkQty} × ${row.unit ?? "item"}`,
        originNote: row.description,
        category: matchedCategory as MarketCategory,
        rating: stats?.avgRating ?? 0,
        reviewCount: stats?.reviewCount ?? 0,
        sold: stats?.soldCount ?? 0,
        retailPrice,
        bulkPrice,
        bulkMinQty: minBulkQty,
        featuredOrder: -1 - idx,
      };
    });
  } catch {
    return [];
  }
}

async function MarketLoader({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  await connection();
  const [params, products, categories, dbCategories] = await Promise.all([
    searchParams,
    listMarketProducts(),
    getMarketCategories(),
    getDbMarketCategories().catch(() => [] as ReadonlyArray<ServiceCategoryMeta>),
  ]);
  const liveProducts = await loadLiveMarketProducts(categories);
  const liveIds = new Set(liveProducts.map((p) => p.id));
  const combinedProducts = [...liveProducts, ...products.filter((p) => !liveIds.has(p.id))];

  const initialQuery = typeof params.q === "string" ? params.q.trim() : "";
  const initialMode = parsePricingMode(params.mode);
  const initialCategory = parseCategory(params.category, categories, dbCategories);

  return (
    <MarketCatalogue
      key={`${initialQuery}|${initialCategory}|${initialMode}`}
      products={combinedProducts}
      categories={categories}
      initialQuery={initialQuery}
      initialCategory={initialCategory}
      initialMode={initialMode}
    />
  );
}

export default function MarketPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  return (
    <div id="top" className="flex min-h-screen flex-col bg-cream text-ink">
      <SiteHeader />

      <main className="flex-1 pt-[var(--sv-hdr-h)]">
        <Suspense fallback={<MarketWorkspaceSkeleton />}>
          <MarketLoader searchParams={searchParams} />
        </Suspense>
      </main>

      <SiteFooter />
    </div>
  );
}
