import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import type { Metadata } from "next";
import { eq, getDb, liveListings } from "@servyn/db";
import {
  createCatalogRepository,
  createProductRepository,
  createVendorRepository,
} from "@servyn/domain-catalog";
import { createReviewsRepository } from "@servyn/domain-reviews";
import { createCommerceRepository } from "@servyn/domain-commerce";
import { createIdentityRepository } from "@servyn/domain-identity";
import { asProductId, asUserId } from "@servyn/core";
import { getCurrentIdentity } from "@/lib/auth";
import { JsonLdScript } from "@/components/seo/JsonLdScript";
import { SiteFooter } from "@/components/home/SiteFooter";
import { SiteHeader } from "@/components/home/SiteHeader";
import { DeliveryEstimatePopover } from "@/components/market/DeliveryEstimatePopover";
import { ProductGallery } from "@/components/market/ProductGallery";
import { ProductPurchasePanel } from "@/components/market/ProductPurchasePanel";
import { ProductReviewsSection } from "@/components/market/ProductReviewsSection";
import { ReportListingDialog } from "@/components/market/ReportListingDialog";
import { MarketWorkspaceSkeleton } from "@/components/ui/skeleton";
import { createApiLogger } from "@/lib/api-guard";
import { loadMarketplaceStatsMap, type ListingStats } from "@/lib/marketplace-stats";
import {
  MARKET_PRODUCTS,
  PRODUCT_CATEGORY_SLUG_BY_LABEL,
  type MarketProductId,
} from "@/lib/mock-market";
import { buildBreadcrumbSchema, buildProductSchema } from "@/lib/seo/json-ld";
import { buildMetadata, SITE_URL } from "@/lib/seo/metadata";
import { buildCustomerDisplayName } from "@/lib/review-helpers";

const logger = createApiLogger("market.product.page");

// ─── Page-level view model ─────────────────────────────────────────────────────

interface ProductPageData {
  source: "db" | "live" | "mock";
  productId: string | null;
  slug: string;
  title: string;
  description: string;
  priceMinorRetail: number;
  bulkTiers: ReadonlyArray<{ minQty: number; priceMinor: number; label?: string }>;
  stock: number;
  photos: ReadonlyArray<{ url: string; alt?: string }>;
  mockIllustrationId: MarketProductId | null;
  categoryName: string;
  categorySlug: string;
  sellerName: string;
  sellerSlug: string | null;
  dispatchDays: number | null;
  deliveryNote: string | null;
  returnsPolicy: string | null;
  stats: ListingStats | null;
  rating: number;
  reviewCount: number;
  soldCount: number;
  /** DB-sourced reviews (U27) — empty for live/mock sources. */
  dbReviews: ReadonlyArray<{ id?: string; author: string; rating: number; comment: string; date: string }>;
}

function kebab(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "seller"
  );
}

function emptyStats(): ListingStats {
  return {
    soldCount: 0,
    reviewCount: 0,
    avgRating: 0,
    bookedSlots: [],
    ratingBreakdown: [
      { stars: 5, count: 0 },
      { stars: 4, count: 0 },
      { stars: 3, count: 0 },
      { stars: 2, count: 0 },
      { stars: 1, count: 0 },
    ],
    reviewList: [],
  };
}

// ─── Resolution: DB products → live_listings demo rows → mock catalogue ──────

async function resolveDbProduct(slug: string): Promise<ProductPageData | null> {
  try {
    const db = getDb();
    const record = await createProductRepository(db).findProductBySlug(slug);
    if (!record || record.listingStatus !== "active") return null;

    const [category, vendorProfile] = await Promise.all([
      createCatalogRepository(db).findCategoryById(record.categoryId),
      createVendorRepository(db).findVendorProfileByUserId(record.sellerId),
    ]);
    if (!category) return null;

    // Fetch real reviews and sold count (U27)
    const reviewsRepo = createReviewsRepository(db);
    const commerceRepo = createCommerceRepository(db);
    const identityRepo = createIdentityRepository(db);

    const [publishedReviews, reviewStats, soldCount] = await Promise.all([
      reviewsRepo.findPublishedReviewsByProductId(record.id, { limit: 10 }),
      reviewsRepo.getProductReviewStats(record.id),
      commerceRepo.findDeliveredOrderCountByProductId(record.id),
    ]);

    // Resolve customer display names via batch customerProfiles lookup
    const customerIds = [...new Set(publishedReviews.map((r) => String(r.customerId)))];
    const profiles = await identityRepo
      .findCustomerProfilesByUserIds(customerIds.map(asUserId))
      .catch(() => []);
    const userMap = new Map(profiles.map((p) => [String(p.userId), p.displayName]));

    const dbReviews = publishedReviews.map((r) => ({
      id: String(r.id),
      author: buildCustomerDisplayName(userMap.get(String(r.customerId))),
      rating: r.rating,
      comment: r.body ?? "",
      date: r.createdAt.toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
      }),
    }));

    const { reviewCount, avgRating } = reviewStats;

    const storefront = vendorProfile?.sellerStorefront ?? null;
    return {
      source: "db",
      productId: record.id,
      slug: record.slug,
      title: record.title,
      description: record.description ?? "",
      priceMinorRetail: record.price.amountMinor,
      bulkTiers: record.bulkOptions,
      stock: record.stock,
      photos: record.images.map((img) => ({ url: img.url, alt: img.alt })),
      mockIllustrationId: null,
      categoryName: category.name,
      categorySlug: category.slug,
      sellerName: vendorProfile?.businessName ?? "Servyn seller",
      sellerSlug: vendorProfile?.isSeller ? vendorProfile.slug : null,
      dispatchDays: storefront?.dispatchDays ?? null,
      deliveryNote: storefront?.deliveryNote ?? null,
      returnsPolicy: storefront?.returnsPolicy ?? null,
      stats: null,
      rating: avgRating,
      reviewCount,
      soldCount,
      dbReviews,
    };
  } catch (err) {
    logger.warn("failed to resolve DB product", { slug, err: String(err) });
    return null;
  }
}

async function resolveLiveProduct(slug: string): Promise<ProductPageData | null> {
  try {
    const db = getDb();
    const [row] = await db
      .select()
      .from(liveListings)
      .where(eq(liveListings.slug, slug))
      .limit(1);
    if (!row || row.kind !== "product") return null;

    const categories = await createCatalogRepository(db).listCategories("product");
    const category =
      categories.find((c) => c.id === row.categoryId) ??
      categories.find((c) => c.name === row.category);
    if (!category) return null;

    const statsMap = await loadMarketplaceStatsMap([row]);
    const stats = statsMap.get(row.id) ?? emptyStats();
    const photos = Array.isArray(row.photos) ? row.photos : [];
    return {
      source: "live",
      productId: null,
      slug: row.slug,
      title: row.title,
      description: row.description,
      priceMinorRetail: row.priceMinor,
      bulkTiers:
        row.bulkPriceMinor !== null && row.minBulkQty !== null
          ? [{ minQty: row.minBulkQty, priceMinor: row.bulkPriceMinor }]
          : [],
      stock: row.stock ?? 20,
      photos: photos.map((url) => ({ url })),
      mockIllustrationId: null,
      categoryName: category.name,
      categorySlug: category.slug,
      sellerName: row.ownerName,
      sellerSlug: kebab(row.ownerName),
      dispatchDays: null,
      deliveryNote: null,
      returnsPolicy: null,
      stats,
      rating: stats.avgRating,
      reviewCount: stats.reviewCount,
      soldCount: stats.soldCount,
      dbReviews: [],
    };
  } catch (err) {
    logger.warn("failed to resolve live listing product", { slug, err: String(err) });
    return null;
  }
}

function resolveMockProduct(slug: string): ProductPageData | null {
  const entry = MARKET_PRODUCTS.find((p) => (p.slug ?? p.id) === slug);
  if (!entry) return null;
  const categorySlug =
    entry.categorySlug ?? PRODUCT_CATEGORY_SLUG_BY_LABEL[entry.category] ?? "food-pantry";
  const photos = entry.photos ?? [];
  return {
    source: "mock",
    productId: null,
    slug: entry.slug ?? entry.id,
    title: entry.title,
    description: entry.originNote,
    priceMinorRetail: Math.round(entry.retailPrice * 100),
    bulkTiers:
      entry.bulkPrice < entry.retailPrice
        ? [{ minQty: entry.bulkMinQty, priceMinor: Math.round(entry.bulkPrice * 100) }]
        : [],
    stock: entry.stock ?? 20,
    photos: photos.map((url) => ({ url })),
    mockIllustrationId: entry.id,
    categoryName: entry.category,
    categorySlug,
    sellerName: entry.vendor,
    sellerSlug: kebab(entry.vendor),
    dispatchDays: null,
    deliveryNote: null,
    returnsPolicy: null,
    stats: null,
    rating: entry.rating,
    reviewCount: entry.reviewCount ?? 0,
    soldCount: entry.sold,
    dbReviews: [],
  };
}

async function resolveProduct(slug: string): Promise<ProductPageData | null> {
  return (
    (await resolveDbProduct(slug)) ??
    (await resolveLiveProduct(slug)) ??
    resolveMockProduct(slug)
  );
}

// ─── Metadata ─────────────────────────────────────────────────────────────────

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string; product: string }>;
}): Promise<Metadata> {
  const { slug, product } = await params;
  const data = await resolveProduct(product);
  if (!data || data.categorySlug !== slug) {
    return buildMetadata({
      title: "Product — Servyn African Market",
      description: "Browse African products on Servyn.",
      canonical: `${SITE_URL}/market/${slug}/${product}`,
      noindex: true,
    });
  }
  const description =
    data.description.length > 0
      ? data.description.slice(0, 155)
      : `Buy ${data.title} from ${data.sellerName} on the Servyn African Market.`;
  const firstPhoto = data.photos[0]?.url;
  return buildMetadata({
    title: `${data.title} — ${data.categoryName} | Servyn African Market`,
    description,
    canonical: `${SITE_URL}/market/${data.categorySlug}/${data.slug}`,
    ogImage:
      firstPhoto && firstPhoto.startsWith("https://") ? firstPhoto : undefined,
  });
}

// ─── Page ─────────────────────────────────────────────────────────────────────

async function ProductPageContent({
  slug,
  product,
}: {
  slug: string;
  product: string;
}) {
  const data = await resolveProduct(product);
  if (!data) {
    // Unknown slug under a known category: not found (no thin pages).
    notFound();
  }
  if (data.categorySlug !== slug) {
    // Canonicalise nested URLs to the product's own category segment.
    redirect(`/market/${data.categorySlug}/${data.slug}`);
  }

  const href = `/market/${data.categorySlug}/${data.slug}`;
  const breadcrumbSchema = buildBreadcrumbSchema([
    { name: "Home", url: SITE_URL },
    { name: "African Market", url: `${SITE_URL}/market` },
    { name: data.categoryName, url: `${SITE_URL}/market/${data.categorySlug}` },
    { name: data.title, url: `${SITE_URL}${href}` },
  ]);

  // Guard: only emit AggregateRating when reviewCount >= 5 (thin signal is misleading).
  const jsonLdReviewCount = data.reviewCount >= 5 ? data.reviewCount : 0;
  const jsonLdRatingValue = data.reviewCount >= 5 ? data.rating : undefined;

  const productSchema = buildProductSchema({
    name: data.title,
    description: data.description || `${data.title} from ${data.sellerName}`,
    url: `${SITE_URL}${href}`,
    seller: data.sellerName,
    retailPrice: data.priceMinorRetail / 100,
    currency: "GBP",
    availability: data.stock > 0 ? "InStock" : "OutOfStock",
    images: data.photos.map((photo) => photo.url).filter((url) => url.startsWith("https://")),
    reviewCount: jsonLdReviewCount,
    ratingValue: jsonLdRatingValue,
  });

  // For DB-sourced products use real reviews; for others use stats review list.
  const reviews =
    data.source === "db"
      ? [...data.dbReviews]
      : (data.stats?.reviewList ?? []).map((review) => ({
          author: review.author,
          rating: review.rating,
          comment: review.comment,
          date: review.date,
        }));

  // Resolve reviewCta for signed-in customers with an unreviewed delivered order
  let reviewCta: { orderId: string } | null = null;
  if (data.source === "db" && data.productId) {
    const session = await getCurrentIdentity().catch(() => null);
    if (session) {
      const db = getDb();
      const commerceRepo = createCommerceRepository(db);
      const reviewsRepo = createReviewsRepository(db);
      const deliveredOrderIds = await commerceRepo
        .findDeliveredOrderIdsByCustomerAndProduct(
          asUserId(session.identity.user.id),
          asProductId(data.productId),
        )
        .catch(() => []);
      for (const orderId of deliveredOrderIds) {
        const existing = await reviewsRepo.findReviewByOrderId(orderId).catch(() => null);
        if (!existing) {
          reviewCta = { orderId: String(orderId) };
          break;
        }
      }
    }
  }

  return (
    <>
      <JsonLdScript schema={[breadcrumbSchema, productSchema]} />

      <div className="mx-auto w-full max-w-[1160px] px-6 py-8 lg:px-8 lg:py-10">
        <nav aria-label="Breadcrumb" className="mb-6 flex flex-wrap items-center gap-1.5 text-xs text-mut">
          <Link href="/" className="hover:text-ink hover:underline">Home</Link>
          <span aria-hidden="true">/</span>
          <Link href="/market" className="hover:text-ink hover:underline">African Market</Link>
          <span aria-hidden="true">/</span>
          <Link href={`/market/${data.categorySlug}`} className="hover:text-ink hover:underline">
            {data.categoryName}
          </Link>
          <span aria-hidden="true">/</span>
          <span className="font-semibold text-ink-2">{data.title}</span>
        </nav>

        <div className="grid gap-8 lg:grid-cols-[1.05fr_1fr] lg:items-start">
          <ProductGallery
            photos={data.photos}
            title={data.title}
            fallbackIllustrationId={data.mockIllustrationId ?? undefined}
          />

          <div className="space-y-5">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-lav px-2.5 py-0.5 text-[11px] font-bold text-lav-d">
                  {data.categoryName}
                </span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                    data.stock > 5
                      ? "bg-mint text-mint-d"
                      : data.stock > 0
                        ? "bg-butter text-butter-d"
                        : "bg-blush text-blush-d"
                  }`}
                >
                  {data.stock > 0 ? `${data.stock} in stock` : "Out of stock"}
                </span>
              </div>
              <h1 className="mt-3 font-serif text-2xl font-semibold text-ink sm:text-3xl">
                {data.title}
              </h1>
              <p className="mt-2 text-xs text-mut">
                Sold by{" "}
                {data.sellerSlug ? (
                  <Link
                    href={`/sellers/${encodeURIComponent(data.sellerSlug)}`}
                    className="font-semibold text-leaf-700 hover:text-leaf-900 hover:underline"
                  >
                    {data.sellerName}
                  </Link>
                ) : (
                  <span className="font-semibold text-ink-2">{data.sellerName}</span>
                )}
              </p>
            </div>

            <div className="rounded-xl border border-line bg-surface-2 p-4">
              <h2 className="text-[11px] font-bold uppercase tracking-wider text-mut">
                Product description
              </h2>
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-ink-2">
                {data.description || `${data.title} listed by ${data.sellerName}.`}
              </p>
            </div>

            <ProductPurchasePanel
              productId={data.productId}
              slug={data.slug}
              categorySlug={data.categorySlug}
              title={data.title}
              image={data.photos[0]?.url ?? null}
              sellerName={data.sellerName}
              priceMinorRetail={data.priceMinorRetail}
              bulkOptions={[...data.bulkTiers]}
              stock={data.stock}
              isSample={data.source === "mock"}
            />

            <div className="rounded-[22px] border border-line bg-surface p-5 shadow-soft">
              <h2 className="text-[11px] font-bold uppercase tracking-wider text-mut">
                Delivery &amp; returns
              </h2>
              <ul className="mt-2 space-y-1.5 text-[13px] text-ink-2">
                <li>
                  Dispatch:{" "}
                  {data.dispatchDays
                    ? `within ${data.dispatchDays} working day${data.dispatchDays === 1 ? "" : "s"} of your order`
                    : "confirmed by the seller at checkout"}
                </li>
                {data.deliveryNote && <li>{data.deliveryNote}</li>}
                <li>
                  Returns:{" "}
                  {data.returnsPolicy ??
                    "covered by the Servyn product returns and delivery policy"}
                </li>
              </ul>
              <div className="mt-3 flex flex-wrap items-center gap-4">
                <DeliveryEstimatePopover slug={data.slug} />
                <ReportListingDialog
                  productSlug={data.slug}
                  productTitle={data.title}
                  productHref={href}
                />
              </div>
              <Link
                href="/refunds"
                className="mt-3 inline-block text-[11.5px] font-semibold text-leaf-700 underline-offset-4 hover:underline"
              >
                Read the returns &amp; delivery policy
              </Link>
            </div>
          </div>
        </div>

        <ProductReviewsSection
          rating={data.rating}
          reviewCount={data.reviewCount}
          soldCount={data.soldCount}
          reviews={reviews}
          reviewCta={reviewCta}
        />
      </div>
    </>
  );
}

export default function MarketProductPage({
  params,
}: {
  params: Promise<{ slug: string; product: string }>;
}) {
  return (
    <div id="top" className="flex min-h-screen flex-col bg-cream text-ink">
      <SiteHeader />
      <main className="flex-1 pt-[var(--sv-hdr-h)]">
        <Suspense fallback={<MarketWorkspaceSkeleton />}>
          <ProductPageContentWrapper params={params} />
        </Suspense>
      </main>
      <SiteFooter />
    </div>
  );
}

async function ProductPageContentWrapper({
  params,
}: {
  params: Promise<{ slug: string; product: string }>;
}) {
  const { slug, product } = await params;
  return <ProductPageContent slug={slug} product={product} />;
}
