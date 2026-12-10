import type { MetadataRoute } from "next";
import { eq, getDb, liveListings } from "@servyn/db";
import { createCatalogRepository, createVendorRepository } from "@servyn/domain-catalog";
import { createApiLogger } from "@/lib/api-guard";
import { getAllGuides } from "@/lib/guides";
import { SITE_URL } from "@/lib/seo/metadata";

const logger = createApiLogger("sitemap");

const HOME_ROUTE = "";
const CORE_DIRECTORY_ROUTES = ["/services", "/market", "/categories", "/guides"] as const;
const INFO_ROUTES = [
  "/list-with-us",
  "/pricing",
  "/contact",
  "/company",
  "/data-sharing",
  "/ai-match/how-it-works",
] as const;
const LEGAL_ROUTES = ["/terms", "/privacy", "/refunds", "/cookies"] as const;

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
      changeFrequency: "monthly",
      priority: 0.6,
    }));
  } catch (err) {
    logger.warn("sitemap failed to load guides", { err: String(err) });
    guideEntries = [];
  }

  // 7. Market product slugs from DB (live_listings where kind = "product")
  let productEntries: MetadataRoute.Sitemap = [];
  try {
    const db = getDb();
    const rows = await db
      .select({ slug: liveListings.slug })
      .from(liveListings)
      .where(eq(liveListings.kind, "product"));
    productEntries = rows.map((row) => ({
      url: `${SITE_URL}/market/${row.slug}`,
      changeFrequency: "weekly",
      priority: 0.7,
    }));
  } catch (err) {
    logger.warn("sitemap failed to load market products", { err: String(err) });
    productEntries = [];
  }

  return [
    ...staticEntries,
    ...vendorEntries,
    ...categoryEntries,
    ...categoryLocationEntries,
    ...locationEntries,
    ...guideEntries,
    ...productEntries,
  ];
}
