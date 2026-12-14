import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import type { Metadata } from "next";
import { desc, eq, getDb } from "@servyn/db";
import { liveListings } from "@servyn/db";
import { createCatalogRepository, createProductRepository, productRecordToDto } from "@servyn/domain-catalog";
import { SiteHeader } from "@/components/home/SiteHeader";
import { SiteFooter } from "@/components/home/SiteFooter";
import { MarketCatalogue } from "@/components/market/MarketCatalogue";
import { MarketWorkspaceSkeleton } from "@/components/ui/skeleton";
import { JsonLdScript } from "@/components/seo/JsonLdScript";
import { buildBreadcrumbSchema } from "@/lib/seo/json-ld";
import { buildMetadata, SITE_URL } from "@/lib/seo/metadata";
import {
  getMarketCategories,
  type MarketCategory,
  type PricingMode,
} from "@/lib/data/market";
import type { MarketProduct, MarketProductId } from "@/lib/mock-market";
import { loadMarketplaceStatsMap } from "@/lib/marketplace-stats";

/** Minimum active listings required to render a full category page. */
const MIN_LISTINGS = 3;

/** Resolve tint token → Tailwind background class. */
const TINT_BG_MAP: Record<string, string> = {
  peach: "bg-peach",
  blush: "bg-blush",
  mint: "bg-mint",
  sky: "bg-sky",
  lav: "bg-lav",
  butter: "bg-butter",
  rose: "bg-rose",
  sage: "bg-sage",
};

const TINT_TEXT_MAP: Record<string, string> = {
  peach: "text-peach-d",
  blush: "text-blush-d",
  mint: "text-mint-d",
  sky: "text-sky-d",
  lav: "text-lav-d",
  butter: "text-butter-d",
  rose: "text-rose-d",
  sage: "text-sage-d",
};

// ─── Static params ────────────────────────────────────────────────────────────

export async function generateStaticParams() {
  try {
    const cats = await createCatalogRepository(getDb()).listCategories("product");
    const params = cats.filter((c) => c.active).map((c) => ({ slug: c.slug }));
    return params.length > 0 ? params : [{ slug: "food-pantry" }];
  } catch {
    return [{ slug: "food-pantry" }];
  }
}

// ─── Metadata ─────────────────────────────────────────────────────────────────

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  try {
    const category = await createCatalogRepository(getDb()).findCategoryBySlug(slug);
    if (!category || category.kind !== "product") {
      return buildMetadata({
        title: "Product category — Servyn African Market",
        description: "Browse African products on Servyn.",
        canonical: `${SITE_URL}/market/${slug}`,
        noindex: true,
      });
    }
    return buildMetadata({
      title: `${category.name} — African Market | Servyn`,
      description:
        category.description ??
        `Shop ${category.name.toLowerCase()} from Manchester-based African sellers on Servyn.`,
      canonical: `${SITE_URL}/market/${slug}`,
    });
  } catch {
    return buildMetadata({
      title: "African Market — Servyn",
      description: "Browse African products on Servyn.",
      canonical: `${SITE_URL}/market/${slug}`,
      noindex: true,
    });
  }
}

// ISR handled by nextConfig.cacheComponents — no route-segment revalidate needed (AD-57)

// ─── Data loader ──────────────────────────────────────────────────────────────

async function loadCategoryProducts(
  categoryId: string,
  categoryName: string,
  categorySlug: string,
): Promise<MarketProduct[]> {
  try {
    const db = getDb();
    const [rows, productRecords] = await Promise.all([
      db
        .select()
        .from(liveListings)
        .where(eq(liveListings.kind, "product"))
        .orderBy(desc(liveListings.createdAt)),
      createProductRepository(db).listActiveProducts({
        categoryId,
        limit: 50,
        offset: 0,
      }),
    ]);

    const statsMap = await loadMarketplaceStatsMap(rows);

    const slugById = new Map(
      (await createCatalogRepository(db).listCategories("product")).map((c) => [c.id as string, c.slug]),
    );

    // DB products (authoritative)
    const dbProducts: MarketProduct[] = productRecords.products.map((record, idx) => {
      const dto = productRecordToDto(record);
      const bulkTier = dto.bulkOptions?.[0];
      return {
        id: dto.id as MarketProductId,
        slug: dto.slug,
        categorySlug,
        ownerUserId: dto.sellerId,
        photos: dto.images.map((img) => img.url),
        stock: dto.stock,
        unit: "item",
        vendor: "Servyn Seller",
        vendorArea: "Manchester",
        title: dto.title,
        name: dto.title,
        packSize: bulkTier ? `${bulkTier.minQty}+ items` : "1 item",
        originNote: dto.description ?? "",
        category: categoryName as MarketCategory,
        rating: 0,
        reviewCount: 0,
        sold: 0,
        retailPrice: dto.priceMinor / 100,
        bulkPrice: bulkTier ? bulkTier.priceMinor / 100 : dto.priceMinor / 100,
        bulkMinQty: bulkTier?.minQty ?? 5,
        featuredOrder: -1 - idx,
      };
    });

    // live_listings products (denormalised, filtered to this categoryId)
    const liveProducts: MarketProduct[] = rows
      .filter((row) => row.categoryId === categoryId)
      .map((row, idx) => {
        const stats = statsMap.get(row.id);
        const retailPrice = Number((row.priceMinor / 100).toFixed(2));
        const bulkPrice = Number(((row.bulkPriceMinor ?? row.priceMinor) / 100).toFixed(2));
        const minBulkQty = row.minBulkQty ?? 5;
        return {
          id: row.id as MarketProductId,
          slug: row.slug,
        categorySlug: (row.categoryId ? slugById.get(row.categoryId) : undefined) ?? categorySlug,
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
          category: categoryName as MarketCategory,
          rating: stats?.avgRating ?? 0,
          reviewCount: stats?.reviewCount ?? 0,
          sold: stats?.soldCount ?? 0,
          retailPrice,
          bulkPrice,
          bulkMinQty: minBulkQty,
          featuredOrder: -1 - idx,
        };
      });

    const liveIds = new Set(liveProducts.map((p) => p.id));
    return [...liveProducts, ...dbProducts.filter((p) => !liveIds.has(p.id))];
  } catch {
    return [];
  }
}

// ─── Page ─────────────────────────────────────────────────────────────────────

async function CategoryPageContent({ slug }: { slug: string }) {
  const db = getDb();
  const [category, allMarketCategories] = await Promise.all([
    createCatalogRepository(db).findCategoryBySlug(slug),
    getMarketCategories(),
  ]);

  if (!category || category.kind !== "product" || !category.active) {
    return notFound();
  }

  const products = await loadCategoryProducts(category.id, category.name, category.slug);

  const tintBg = TINT_BG_MAP[category.tint ?? ""] ?? "bg-butter";
  const tintText = TINT_TEXT_MAP[category.tint ?? ""] ?? "text-butter-d";

  const breadcrumbSchema = buildBreadcrumbSchema([
    { name: "Home", url: SITE_URL },
    { name: "African Market", url: `${SITE_URL}/market` },
    { name: category.name, url: `${SITE_URL}/market/${slug}` },
  ]);

  return (
    <>
      <JsonLdScript schema={breadcrumbSchema} />

      {/* Category hero */}
      <div className={`${tintBg} py-10`}>
        <div className="mx-auto max-w-[var(--sv-wrap)] px-6">
          <nav aria-label="Breadcrumb" className="mb-4 flex items-center gap-1.5 text-xs text-mut">
            <Link href="/" className="hover:text-ink hover:underline">
              Home
            </Link>
            <span aria-hidden="true">/</span>
            <Link href="/market" className="hover:text-ink hover:underline">
              African Market
            </Link>
            <span aria-hidden="true">/</span>
            <span className={`font-semibold ${tintText}`}>{category.name}</span>
          </nav>
          <h1 className={`font-serif text-3xl font-semibold sm:text-4xl ${tintText}`}>
            {category.name}
          </h1>
          {category.description && (
            <p className={`mt-2 max-w-xl text-sm ${tintText} opacity-80`}>
              {category.description}
            </p>
          )}
        </div>
      </div>

      {products.length < MIN_LISTINGS ? (
        <div className="mx-auto max-w-[var(--sv-wrap)] px-6 py-20 text-center">
          <p className="text-mut">
            We&apos;re bringing more {category.name.toLowerCase()} sellers to Servyn soon.
          </p>
        </div>
      ) : (
        <MarketCatalogue
          products={products}
          categories={allMarketCategories}
          initialQuery=""
          initialCategory={category.name as MarketCategory}
          initialMode={"retail" as PricingMode}
          showCategoryFilter={false}
        />
      )}
    </>
  );
}

export default function MarketCategoryPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <div id="top" className="flex min-h-screen flex-col bg-cream text-ink">
      <SiteHeader />
      <main className="flex-1 pt-[var(--sv-hdr-h)]">
        <Suspense fallback={<MarketWorkspaceSkeleton />}>
          <CategoryPageContentWrapper params={params} />
        </Suspense>
      </main>
      <SiteFooter />
    </div>
  );
}

async function CategoryPageContentWrapper({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <CategoryPageContent slug={slug} />;
}
