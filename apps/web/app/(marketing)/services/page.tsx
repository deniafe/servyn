import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { desc, eq, getDb, liveListings, sql, users } from "@servyn/db";
import {
  createCatalogRepository,
  createVendorRepository,
  findClosestArea,
} from "@servyn/domain-catalog";
import { SiteFooter } from "@/components/home/SiteFooter";
import { SiteHeader } from "@/components/home/SiteHeader";
import { ServicesDirectory } from "@/components/services/ServicesDirectory";
import { ServicesWorkspaceSkeleton } from "@/components/ui/skeleton";
import { buildMetadata, SITE_URL } from "@/lib/seo/metadata";
import { getCategoryTree, type CategoryNodeDto } from "@/lib/data/taxonomy";
import {
  getServiceAreas,
  getServiceCategories,
  listServiceProviders,
  type ServiceCategoryMeta,
  type ServiceCategorySlug,
  type ServiceProvider,
} from "@/lib/data/services";
import { SERVICE_PROVIDERS } from "@/lib/mock-services";
import { loadMarketplaceStatsMap } from "@/lib/marketplace-stats";
import { coarsenCoordinate } from "@/lib/public-location";
import { createApiLogger } from "@/lib/api-guard";

const logger = createApiLogger("services.page");

export const metadata: Metadata = buildMetadata({
  title: "Services in Manchester — Servyn",
  description:
    "Browse verified African and Afro-Caribbean service providers across Manchester with transparent starting prices and protected payment.",
  canonical: `${SITE_URL}/services`,
  ogType: "website",
});

type SearchMode = "auto" | "ai" | "keyword";

function parseMode(value: string | string[] | undefined): SearchMode {
  const raw = typeof value === "string" ? value : undefined;
  if (raw === "ai") return "ai";
  if (raw === "keyword" || raw === "kw") return "keyword";
  return "auto";
}

function parseCategory(
  value: string | string[] | undefined,
  known: ReadonlyArray<{ slug: ServiceCategorySlug }>,
  tree: ReadonlyArray<CategoryNodeDto>,
): "all" | ServiceCategorySlug {
  const raw = typeof value === "string" ? value : undefined;
  if (!raw) return "all";
  if (known.some((category) => category.slug === raw)) {
    return raw as ServiceCategorySlug;
  }
  // Subcategory links (e.g. /services?category=braids-locs from /categories)
  // resolve to their parent root category so the filter rail activates it.
  for (const root of tree) {
    if (
      root.active &&
      root.children.some((child) => child.active && child.slug === raw) &&
      known.some((category) => category.slug === root.slug)
    ) {
      return root.slug as ServiceCategorySlug;
    }
  }
  return "all";
}

async function loadLiveServiceProviders(
  categories: ReadonlyArray<ServiceCategoryMeta>,
): Promise<ServiceProvider[]> {
  try {
    const db = getDb();
    const rows = await db
      .select({ listing: liveListings })
      .from(liveListings)
      .leftJoin(users, eq(liveListings.ownerUserId, users.id))
      .where(
        sql`${liveListings.kind} = 'service' AND (${users.id} IS NULL OR ${users.status} = 'active')`,
      )
      .orderBy(desc(liveListings.createdAt));

    const listingRows = rows.map((r) => r.listing);

    // Canonical taxonomy lookups: id → slug, label → slug (legacy rows), slug → label.
    const taxonomyRows = await createCatalogRepository(db).listCategories("service");
    const slugById = new Map(taxonomyRows.map((row) => [row.id as string, row.slug]));
    const slugByLabel = new Map(taxonomyRows.map((row) => [row.name.toLowerCase(), row.slug]));
    const labelBySlug = new Map(taxonomyRows.map((row) => [row.slug, row.name]));

    const statsMap = await loadMarketplaceStatsMap(listingRows);
    const templateAvailability = SERVICE_PROVIDERS[0]?.availability ?? [];

    return listingRows.map((row, idx) => {
      const stats = statsMap.get(row.id);
      const rowCategorySlug = row.categoryId
        ? (slugById.get(row.categoryId) ?? undefined)
        : slugByLabel.get(row.category.toLowerCase());
      const catMeta =
        (rowCategorySlug !== undefined
          ? categories.find((c) => c.slug === rowCategorySlug)
          : undefined) ??
        categories.find((c) => c.slug === "other-local-services") ??
        categories[0]!;
      const categoryLabel =
        (rowCategorySlug !== undefined ? labelBySlug.get(rowCategorySlug) : undefined) ??
        row.category;
      const pricePounds = Math.max(1, Math.round(row.priceMinor / 100));
      const initials =
        row.ownerName
          .split(/\s+/)
          .filter(Boolean)
          .slice(0, 2)
          .map((w) => w[0]?.toUpperCase() ?? "")
          .join("") || "SV";
      const durationMins = row.durationMins ?? 60;

      return {
        id: row.slug,
        ownerUserId: row.ownerUserId,
        photos: Array.isArray(row.photos) ? row.photos : [],
        address: undefined,
        lat: coarsenCoordinate(row.lat),
        lng: coarsenCoordinate(row.lng),
        initials,
        name: row.ownerName,
        categorySlug: catMeta.slug,
        categoryLabel: categoryLabel,
        area: row.area,
        distance: `${(0.8 + idx * 0.3).toFixed(1)} mi`,
        tagline: row.title,
        about: row.description,
        joinedLabel: "Joined 2026",
        completedBookings: stats?.soldCount ?? 0,
        serviceRadiusLabel: `${row.area} & Greater Manchester`,
        mapPinPosition: { xPercent: 52, yPercent: 48 },
        nextSlot: "Available this week",
        slots: ["10:30", "13:30", "15:00"],
        responseTime: "Replies promptly",
        bannerVar: "var(--sv-peach)",
        rating: stats?.avgRating ?? 0,
        reviews: stats?.reviewCount ?? 0,
        duration: `${durationMins} mins`,
        tags: [row.title, `${durationMins} mins`, row.area],
        startingPrice: pricePounds,
        avatarColorClass: "bg-peach text-peach-d",
        bannerBgClass: "bg-peach/60",
        availableThisWeek: true,
        verified: true,
        recommendedOrder: -1 - idx,
        keywords: [row.title.toLowerCase(), row.category.toLowerCase(), row.area.toLowerCase()],
        offerings: [
          {
            id: row.id,
            name: row.title,
            description: row.description,
            duration: `${durationMins} mins`,
            price: pricePounds,
          },
        ],
        ratingBreakdown: stats?.ratingBreakdown ?? [
          { stars: 5, count: 0 },
          { stars: 4, count: 0 },
          { stars: 3, count: 0 },
          { stars: 2, count: 0 },
          { stars: 1, count: 0 },
        ],
        reviewList: stats?.reviewList ?? [],
        availability: templateAvailability,
      };
    });
  } catch (error) {
    // Live listings are a progressive enhancement over the seeded demo
    // providers; a DB hiccup must not blank the directory.
    logger.warn("live listings read failed; falling back to seeded providers", {
      error: error instanceof Error ? error.message : "unknown",
    });
    return [];
  }
}

// ─── U07: Load real vendor_profiles + services rows ──────────────────────────

async function loadRealServiceProviders(
  categories: ReadonlyArray<ServiceCategoryMeta>,
): Promise<ServiceProvider[]> {
  try {
    const db = getDb();
    const vendorRepo = createVendorRepository(db);
    const catalogRepo = createCatalogRepository(db);

    const [vendorBundles, taxonomyRows, locations] = await Promise.all([
      vendorRepo.listVendorsWithActiveServices(),
      catalogRepo.listCategories("service"),
      catalogRepo.listLocations(true),
    ]);
    if (vendorBundles.length === 0) return [];

    const slugById = new Map(taxonomyRows.map((r) => [r.id as string, r.slug]));
    const labelBySlug = new Map(taxonomyRows.map((r) => [r.slug, r.name]));

    const templateAvailability = SERVICE_PROVIDERS[0]?.availability ?? [];
    const results: ServiceProvider[] = [];

    for (const { vendor, services } of vendorBundles) {
      if (services.length === 0) continue;

      const matchedArea = findClosestArea(locations, vendor.serviceAreaCenter);
      const areaName = matchedArea?.name ?? "Manchester";
      const serviceRadiusLabel = matchedArea
        ? `Serves ${matchedArea.name} & Greater Manchester`
        : "Serves Greater Manchester";

      let categorySlug: ServiceCategorySlug = "other-local-services";
      let categoryLabel = "Other Local Services";

      if (vendor.categoryId) {
        const catSlug = slugById.get(vendor.categoryId);
        if (catSlug) {
          categorySlug = catSlug as ServiceCategorySlug;
          categoryLabel = labelBySlug.get(catSlug) ?? categoryLabel;
        }
      }

      // Fall back to categories list
      const catMeta =
        categories.find((c) => c.slug === categorySlug) ??
        categories.find((c) => c.slug === "other-local-services") ??
        categories[0];

      const lowestPriceMinor = services.reduce(
        (min, s) => Math.min(min, s.price.amountMinor),
        services[0]!.price.amountMinor,
      );

      const initials =
        vendor.businessName
          .split(/\s+/)
          .filter(Boolean)
          .slice(0, 2)
          .map((w) => w[0]?.toUpperCase() ?? "")
          .join("") || "SV";

      results.push({
        id: vendor.slug,
        ownerUserId: vendor.userId as string,
        photos: vendor.galleryImages ?? [],
        address: undefined,
        lat: coarsenCoordinate(vendor.serviceAreaCenter?.lat),
        lng: coarsenCoordinate(vendor.serviceAreaCenter?.lng),
        initials,
        name: vendor.businessName,
        categorySlug: catMeta?.slug ?? categorySlug,
        categoryLabel,
        area: areaName,
        distance: areaName,
        tagline: services[0]?.title ?? vendor.businessName,
        about: vendor.description ?? "",
        joinedLabel: `Active since ${vendor.createdAt.getFullYear()}`,
        completedBookings: 0,
        serviceRadiusLabel,
        mapPinPosition: { xPercent: 50, yPercent: 50 },
        nextSlot: "Available this week",
        slots: ["10:30", "13:30", "15:00"],
        bookedSlots: [],
        responseTime: "Replies promptly",
        bannerVar: "--sv-mint",
        rating: vendor.ratingAvg,
        reviews: vendor.ratingCount,
        duration: `${services[0]?.durationMinutes ?? 60} mins`,
        tags: [categoryLabel, areaName],
        startingPrice: Number((lowestPriceMinor / 100).toFixed(2)),
        avatarColorClass: "bg-leaf-800",
        bannerBgClass: "bg-mint",
        availableThisWeek: true,
        verified: vendor.verificationStatus === "verified",
        recommendedOrder: 0,
        keywords: [
          vendor.businessName.toLowerCase(),
          categoryLabel.toLowerCase(),
          areaName.toLowerCase(),
        ],
        offerings: services.map((s) => ({
          id: s.id as string,
          name: s.title,
          description: s.description ?? "",
          duration: `${s.durationMinutes} mins`,
          price: Number((s.price.amountMinor / 100).toFixed(2)),
        })),
        ratingBreakdown: [
          { stars: 5, count: 0 },
          { stars: 4, count: 0 },
          { stars: 3, count: 0 },
          { stars: 2, count: 0 },
          { stars: 1, count: 0 },
        ],
        reviewList: [],
        availability: templateAvailability,
      });
    }

    return results;
  } catch (error) {
    logger.warn("real vendor providers read failed", {
      error: error instanceof Error ? error.message : "unknown",
    });
    return [];
  }
}

async function ServicesLoader({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  await connection();
  const [params, providers, categories, areas, serviceTree] = await Promise.all([
    searchParams,
    listServiceProviders(),
    getServiceCategories(),
    getServiceAreas(),
    getCategoryTree("service"),
  ]);
  const liveProviders = await loadLiveServiceProviders(categories);

  // U07: also load real vendor_profiles + services rows
  const realProviders = await loadRealServiceProviders(categories);

  // Deduplicate: live_listings takes precedence for owners who have both
  const liveOwnerIds = new Set(liveProviders.map((p) => p.ownerUserId).filter(Boolean));
  const filteredRealProviders = realProviders.filter(
    (p) => !p.ownerUserId || !liveOwnerIds.has(p.ownerUserId),
  );

  const liveIds = new Set([...liveProviders, ...filteredRealProviders].map((p) => p.id));
  const combinedProviders = [
    ...liveProviders,
    ...filteredRealProviders,
    ...providers.filter((p) => !liveIds.has(p.id)),
  ];

  const initialQuery = typeof params.q === "string" ? params.q.trim() : "";
  const initialMode = parseMode(params.mode);
  const initialCategory = parseCategory(params.category, categories, serviceTree);

  return (
    <ServicesDirectory
      key={`${initialQuery}|${initialMode}|${initialCategory}`}
      providers={combinedProviders}
      categories={categories}
      areas={areas}
      initialQuery={initialQuery}
      initialMode={initialMode}
      initialCategory={initialCategory}
    />
  );
}

export default function ServicesPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  return (
    <div id="top" className="flex min-h-screen flex-col bg-cream text-ink">
      <SiteHeader />

      <main className="flex-1 pt-[var(--sv-hdr-h)]">
        <Suspense fallback={<ServicesWorkspaceSkeleton />}>
          <ServicesLoader searchParams={searchParams} />
        </Suspense>
      </main>

      <SiteFooter />
    </div>
  );
}
