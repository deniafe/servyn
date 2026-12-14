import type { MetadataRoute } from "next";
import { eq, getDb, liveListings } from "@servyn/db";
import { createCatalogRepository, createVendorRepository, listActiveProductRefs } from "@servyn/domain-catalog";
import { createApiLogger } from "@/lib/api-guard";
import { getAllGuides } from "@/lib/guides";
import { SITE_URL } from "@/lib/seo/metadata";

const logger = createApiLogger("sitemap");

const HOME_ROUTE = "";
const CORE_DIRECTORY_ROUTES = ["/services", "/market", "/categories", "/guides"] as const;
const INFO_ROUTES = [
  "/list-with-us",
  "/founding-vendor",
  "/pricing",
  "/contact",
  "/company",
  "/data-sharing",
  "/ai-match/how-it-works",
  "/safety",
  "/childcare-safeguarding",
] as const;
const LEGAL_ROUTES = ["/terms", "/privacy", "/refunds", "/cookies", "/messaging-policy"] as const;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // 1. Static routes (excludes /community per U08 spec)
  const staticEntries: MetadataRoute.Sitemap = [
    {
      url: `${SITE_URL}${HOME_ROUTE}`,
      changeFrequency: "daily",
      priority: 1.0,
    },
    ...CORE_DIRECTORY_ROUTES.map((route) => ({
      url: `${SITE_URL}${route}`,
      changeFrequency: "daily" as const,
      priority: 0.9,
    })),
    ...INFO_ROUTES.map((route) => ({
      url: `${SITE_URL}${route}`,
      changeFrequency: "weekly" as const,
      priority: 0.6,
    })),
    ...LEGAL_ROUTES.map((route) => ({
      url: `${SITE_URL}${route}`,
      changeFrequency: "monthly" as const,
      priority: 0.4,
    })),
  ];

  // 2. Active DB vendor slugs (vendor_profiles with active services + live_listings services)
  let vendorEntries: MetadataRoute.Sitemap = [];
  try {
    const db = getDb();
    const vendorRepo = createVendorRepository(db);
    const [vendorBundles, liveServiceRows] = await Promise.all([
      vendorRepo.listVendorsWithActiveServices(),
      db
        .select({ slug: liveListings.slug })
        .from(liveListings)
        .where(eq(liveListings.kind, "service")),
    ]);
    const seenSlugs = new Set<string>();
    for (const { vendor, services } of vendorBundles) {
      if (services.length > 0 && !seenSlugs.has(vendor.slug)) {
        seenSlugs.add(vendor.slug);
        vendorEntries.push({
          url: `${SITE_URL}/services/${vendor.slug}`,
          changeFrequency: "weekly",
          priority: 0.8,
        });
      }
    }
    for (const row of liveServiceRows) {
      if (!seenSlugs.has(row.slug)) {
        seenSlugs.add(row.slug);
        vendorEntries.push({
          url: `${SITE_URL}/services/${row.slug}`,
          changeFrequency: "weekly",
          priority: 0.8,
        });
      }
    }
  } catch (err) {
    logger.warn("sitemap failed to load vendor slugs", { err: String(err) });
    vendorEntries = [];
  }

  // 3. Active service categories: /services/[category.slug]
  let categoryEntries: MetadataRoute.Sitemap = [];
  let activeServiceCategories: Array<{ slug: string }> = [];
  try {
    const db = getDb();
    const catalogRepo = createCatalogRepository(db);
    const allServiceCats = await catalogRepo.listCategories("service");
    activeServiceCategories = allServiceCats.filter((c) => c.active && !c.parentId);
    categoryEntries = activeServiceCategories.map((cat) => ({
      url: `${SITE_URL}/services/${cat.slug}`,
      changeFrequency: "weekly",
      priority: 0.8,
    }));
  } catch (err) {
    logger.warn("sitemap failed to load service categories", { err: String(err) });
    categoryEntries = [];
  }

  // 4 & 5. Active locations & category+location pairs (capped at 200 pairs)
  let categoryLocationEntries: MetadataRoute.Sitemap = [];
  let locationEntries: MetadataRoute.Sitemap = [];
  try {
    const db = getDb();
    const catalogRepo = createCatalogRepository(db);
    const locationsList = await catalogRepo.listLocations(true);
    const activeLocations = locationsList.filter((l) => l.active);
    locationEntries = activeLocations.map((loc) => ({
      url: `${SITE_URL}/locations/${loc.slug}`,
      changeFrequency: "weekly",
      priority: 0.7,
    }));

    const areaLocations = activeLocations.filter((l) => l.kind === "area");
    for (const cat of activeServiceCategories) {
      for (const loc of areaLocations) {
        categoryLocationEntries.push({
          url: `${SITE_URL}/services/${cat.slug}/${loc.slug}`,
          changeFrequency: "weekly",
          priority: 0.7,
        });
        if (categoryLocationEntries.length >= 200) break;
      }
      if (categoryLocationEntries.length >= 200) break;
    }
  } catch (err) {
    logger.warn("sitemap failed to load locations", { err: String(err) });
    categoryLocationEntries = [];
    locationEntries = [];
  }

  // 6. Guide slugs from content/guides/*.mdx
  let guideEntries: MetadataRoute.Sitemap = [];
  try {
    guideEntries = getAllGuides().map((g) => ({
      url: `${SITE_URL}/guides/${g.slug}`,
      changeFrequency: "monthly" as const,
      priority: 0.6,
    }));
  } catch (err) {
    logger.warn("sitemap failed to load guides", { err: String(err) });
    guideEntries = [];
  }

  // 6b. Product category pages: /market/[slug] (U23)
  let productCategoryEntries: MetadataRoute.Sitemap = [];
  try {
    const db = getDb();
    const catalogRepo = createCatalogRepository(db);
    const productCats = await catalogRepo.listCategories("product");
    productCategoryEntries = productCats
      .filter((c) => c.active)
      .map((cat) => ({
        url: `${SITE_URL}/market/${cat.slug}`,
        changeFrequency: "weekly" as const,
        priority: 0.7,
      }));
  } catch (err) {
    logger.warn("sitemap failed to load product categories", { err: String(err) });
    productCategoryEntries = [];
  }

  // 7. Product detail pages: /market/{categorySlug}/{productSlug} (U24).
  // Fixes the U23 defect where product slugs were emitted at /market/{slug},
  // colliding with the product-category route.
  let productEntries: MetadataRoute.Sitemap = [];
  try {
    const db = getDb();
    const [productRefs, productCats, liveRows] = await Promise.all([
      listActiveProductRefs(db),
      catalogRepoForProductCats(db),
      db
        .select({ slug: liveListings.slug, categoryId: liveListings.categoryId })
        .from(liveListings)
        .where(eq(liveListings.kind, "product")),
    ]);
    const categorySlugById = new Map(productCats.map((cat) => [cat.id, cat.slug]));
    const dbProductSlugs = new Set(productRefs.map((ref) => ref.slug));
    const emitted = new Set<string>();
    const emitProductUrl = (categorySlug: string | undefined, productSlug: string) => {
      if (!categorySlug || emitted.has(productSlug)) return;
      emitted.add(productSlug);
      productEntries.push({
        url: `${SITE_URL}/market/${categorySlug}/${productSlug}`,
        changeFrequency: "weekly",
        priority: 0.6,
      });
    };
    for (const ref of productRefs) {
      emitProductUrl(
        ref.categoryId ? categorySlugById.get(ref.categoryId) : undefined,
        ref.slug,
      );
    }
    for (const row of liveRows) {
      if (dbProductSlugs.has(row.slug)) continue;
      emitProductUrl(
        row.categoryId ? categorySlugById.get(row.categoryId) : undefined,
        row.slug,
      );
    }
  } catch (err) {
    logger.warn("sitemap failed to load market products", { err: String(err) });
    productEntries = [];
  }
  // 8. Seller storefront pages: /sellers/{slug} (U24)
  let sellerEntries: MetadataRoute.Sitemap = [];
  try {
    const db = getDb();
    const slugs = await createVendorRepository(db).listSellerStorefrontSlugsWithActiveProducts();
    sellerEntries = slugs.map((slug) => ({
      url: `${SITE_URL}/sellers/${slug}`,
      changeFrequency: "weekly",
      priority: 0.6,
    }));
  } catch (err) {
    logger.warn("sitemap failed to load seller storefronts", { err: String(err) });
    sellerEntries = [];
  }
  return [
    ...staticEntries,
    ...vendorEntries,
    ...categoryEntries,
    ...categoryLocationEntries,
    ...locationEntries,
    ...guideEntries,
    ...productCategoryEntries,
    ...productEntries,
    ...sellerEntries,
  ];
}

async function catalogRepoForProductCats(
  db: ReturnType<typeof getDb>,
): Promise<Array<{ id: string; slug: string }>> {
  const cats = await createCatalogRepository(db).listCategories("product");
  return cats.filter((c) => c.active).map((c) => ({ id: c.id, slug: c.slug }));
}
