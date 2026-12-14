/**
 * Shared helper: load live_listings + vendor_profiles providers for a given
 * category slug, used by the category page (/services/[category]) and the
 * category+location page (/services/[category]/[location]).
 *
 * This deliberately replicates the three-layer resolution from services/page.tsx
 * but scoped to a single category and capped at `limit` results.
 */
import { cache } from "react";
import { money } from "@servyn/core";
import { desc, eq, getDb, liveListings } from "@servyn/db";
import {
  createCatalogRepository,
  createVendorRepository,
  findClosestArea,
} from "@servyn/domain-catalog";
import { computeFee } from "@servyn/domain-payments";
import { createApiLogger } from "@/lib/api-guard";
import { getFeeConfig } from "@/lib/fee-config";

const logger = createApiLogger("category-providers");
import { SERVICE_PROVIDERS } from "@/lib/mock-services";
import { loadMarketplaceStatsMap } from "@/lib/marketplace-stats";
import { coarsenCoordinate } from "@/lib/public-location";
import {
  getServiceCategories,
  listServiceProviders,
  type ServiceCategoryMeta,
  type ServiceCategorySlug,
  type ServiceProvider,
} from "@/lib/data/services";

export async function loadLiveServiceProvidersForCategory(
  categorySlug: string,
  categories: ReadonlyArray<ServiceCategoryMeta>,
  limit = 8,
): Promise<ServiceProvider[]> {
  try {
    const db = getDb();
    const rows = await db
      .select()
      .from(liveListings)
      .where(eq(liveListings.kind, "service"))
      .orderBy(desc(liveListings.createdAt));

    const taxonomyRows = await createCatalogRepository(db).listCategories("service");
    const slugById = new Map(taxonomyRows.map((r) => [r.id as string, r.slug]));
    const slugByLabel = new Map(taxonomyRows.map((r) => [r.name.toLowerCase(), r.slug]));
    const labelBySlug = new Map(taxonomyRows.map((r) => [r.slug, r.name]));

    const filtered = rows.filter((row) => {
      const resolved = row.categoryId
        ? slugById.get(row.categoryId)
        : slugByLabel.get(row.category.toLowerCase());
      return resolved === categorySlug;
    });

    if (filtered.length === 0) return [];
    const statsMap = await loadMarketplaceStatsMap(filtered);
    const templateAvailability = SERVICE_PROVIDERS[0]?.availability ?? [];

    return filtered.slice(0, limit).map((row, idx) => {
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
      const allInMinor = computeFee(money(row.priceMinor), getFeeConfig()).customerTotal.amountMinor;
      const pricePounds = Number((allInMinor / 100).toFixed(2));
      const initials =
        row.ownerName
          .split(/\s+/)
          .filter(Boolean)
          .slice(0, 2)
          .map((w) => w[0]?.toUpperCase() ?? "")
          .join("") || "SV";

      return {
        id: row.slug,
        ownerUserId: row.ownerUserId,
        photos: Array.isArray(row.photos) ? row.photos : [],
        address: undefined,
        lat: coarsenCoordinate(row.lat),
        lng: coarsenCoordinate(row.lng),
        initials,
        name: row.ownerName,
        categorySlug: catMeta.slug as ServiceCategorySlug,
        categoryLabel,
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
        duration: `${row.durationMins ?? 60} mins`,
        tags: [row.title, `${row.durationMins ?? 60} mins`, row.area],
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
            duration: `${row.durationMins ?? 60} mins`,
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
      } satisfies ServiceProvider;
    });
  } catch (err) {
    logger.warn("failed to load live service providers for category", {
      categorySlug,
      err: String(err),
    });
    return [];
  }
}

export async function loadRealVendorProvidersForCategory(
  categorySlug: string,
  categories: ReadonlyArray<ServiceCategoryMeta>,
  limit = 8,
): Promise<ServiceProvider[]> {
  try {
    const db = getDb();
    const vendorRepo = createVendorRepository(db);
    const catalogRepo = createCatalogRepository(db);

    const [vendorBundles, taxonomyRows, locationsList] = await Promise.all([
      vendorRepo.listVendorsWithActiveServices(),
      catalogRepo.listCategories("service"),
      catalogRepo.listLocations(true),
    ]);

    const slugById = new Map(taxonomyRows.map((r) => [r.id as string, r.slug]));
    const labelBySlug = new Map(taxonomyRows.map((r) => [r.slug, r.name]));

    const filtered = vendorBundles.filter(({ vendor }) => {
      if (!vendor.categoryId) return false;
      return slugById.get(vendor.categoryId) === categorySlug;
    });

    if (filtered.length === 0) return [];

    const templateAvailability = SERVICE_PROVIDERS[0]?.availability ?? [];
    const results: ServiceProvider[] = [];

    for (const { vendor, services } of filtered.slice(0, limit)) {
      if (services.length === 0) continue;

      const matchedArea = findClosestArea(locationsList, vendor.serviceAreaCenter);
      const areaName = matchedArea?.name ?? "Manchester";
      const serviceRadiusLabel = matchedArea
        ? `Serves ${matchedArea.name} & Greater Manchester`
        : "Serves Greater Manchester";

      const catSlug = vendor.categoryId ? slugById.get(vendor.categoryId) : undefined;
      const categoryLabel = catSlug
        ? (labelBySlug.get(catSlug) ?? "Other Local Services")
        : "Other Local Services";
      const catMeta =
        categories.find((c) => c.slug === catSlug) ??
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
        lat: undefined,
        lng: undefined,
        initials,
        name: vendor.businessName,
        categorySlug: (catMeta?.slug ?? categorySlug) as ServiceCategorySlug,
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
        bannerVar: "var(--sv-mint)",
        rating: vendor.ratingAvg,
        reviews: vendor.ratingCount,
        duration: `${services[0]?.durationMinutes ?? 60} mins`,
        tags: [categoryLabel, areaName],
        startingPrice: Number(
          (
            computeFee(money(lowestPriceMinor), getFeeConfig()).customerTotal.amountMinor / 100
          ).toFixed(2),
        ),
        avatarColorClass: "bg-leaf-800 text-cream",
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
      } satisfies ServiceProvider);
    }

    return results;
  } catch (err) {
    logger.warn("failed to load real vendor providers for category", {
      categorySlug,
      err: String(err),
    });
    return [];
  }
}

export const loadAllProvidersForCategory = cache(
  async (categorySlug: string, limit = 8): Promise<ServiceProvider[]> => {
    const [mockAll, categories] = await Promise.all([
      listServiceProviders(),
      getServiceCategories(),
    ]);
    const [live, real] = await Promise.all([
      loadLiveServiceProvidersForCategory(categorySlug, categories, limit).catch(() => []),
      loadRealVendorProvidersForCategory(categorySlug, categories, limit).catch(() => []),
    ]);

    const seen = new Set<string>();
    const combined: ServiceProvider[] = [];
    for (const list of [live, real, mockAll.filter((p) => p.categorySlug === categorySlug)]) {
      for (const p of list) {
        if (seen.has(p.id)) continue;
        seen.add(p.id);
        combined.push(p);
        if (combined.length >= limit) return combined;
      }
    }
    return combined;
  },
);

export const loadAllProvidersForLocation = cache(
  async (locationName: string, limit = 12): Promise<ServiceProvider[]> => {
    const locationNameLower = locationName.toLowerCase();
    const matchesLocation = (p: ServiceProvider) =>
      p.area.toLowerCase() === locationNameLower ||
      p.serviceRadiusLabel?.toLowerCase().includes(locationNameLower);

    const [mockAll, categories] = await Promise.all([
      listServiceProviders(),
      getServiceCategories(),
    ]);

    let liveProviders: ServiceProvider[] = [];
    let realProviders: ServiceProvider[] = [];

    try {
      const db = getDb();
      const vendorRepo = createVendorRepository(db);
      const catalogRepo = createCatalogRepository(db);

      const [liveRows, vendorBundles, taxonomyRows, locationsList] = await Promise.all([
        db
          .select()
          .from(liveListings)
          .where(eq(liveListings.kind, "service"))
          .orderBy(desc(liveListings.createdAt)),
        vendorRepo.listVendorsWithActiveServices(),
        catalogRepo.listCategories("service"),
        catalogRepo.listLocations(true),
      ]);

      const slugById = new Map(taxonomyRows.map((r) => [r.id as string, r.slug]));
      const slugByLabel = new Map(taxonomyRows.map((r) => [r.name.toLowerCase(), r.slug]));
      const labelBySlug = new Map(taxonomyRows.map((r) => [r.slug, r.name]));
      const templateAvailability = SERVICE_PROVIDERS[0]?.availability ?? [];

      const matchingLive = liveRows.filter(
        (r) =>
          r.area.toLowerCase() === locationNameLower ||
          `${r.area} & Greater Manchester`.toLowerCase().includes(locationNameLower),
      );
      const statsMap =
        matchingLive.length > 0 ? await loadMarketplaceStatsMap(matchingLive) : new Map();

      liveProviders = matchingLive.slice(0, limit).map((row, idx) => {
        const stats = statsMap.get(row.id);
        const rowCatSlug = row.categoryId
          ? slugById.get(row.categoryId)
          : slugByLabel.get(row.category.toLowerCase());
        const catMeta =
          (rowCatSlug ? categories.find((c) => c.slug === rowCatSlug) : undefined) ??
          categories.find((c) => c.slug === "other-local-services") ??
          categories[0]!;
        const categoryLabel =
          (rowCatSlug ? labelBySlug.get(rowCatSlug) : undefined) ?? row.category;
        const allInMinor = computeFee(money(row.priceMinor), getFeeConfig()).customerTotal.amountMinor;
      const pricePounds = Number((allInMinor / 100).toFixed(2));
        const initials =
          row.ownerName
            .split(/\s+/)
            .filter(Boolean)
            .slice(0, 2)
            .map((w) => w[0]?.toUpperCase() ?? "")
            .join("") || "SV";

        return {
          id: row.slug,
          ownerUserId: row.ownerUserId,
          photos: Array.isArray(row.photos) ? row.photos : [],
          address: undefined,
          lat: coarsenCoordinate(row.lat),
          lng: coarsenCoordinate(row.lng),
          initials,
          name: row.ownerName,
          categorySlug: catMeta.slug as ServiceCategorySlug,
          categoryLabel,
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
          duration: `${row.durationMins ?? 60} mins`,
          tags: [row.title, `${row.durationMins ?? 60} mins`, row.area],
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
              duration: `${row.durationMins ?? 60} mins`,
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
        } satisfies ServiceProvider;
      });

      realProviders = vendorBundles
        .filter(({ services }) => services.length > 0)
        .map(({ vendor, services }) => {
          const matchedArea = findClosestArea(locationsList, vendor.serviceAreaCenter);
          const areaName = matchedArea?.name ?? "Manchester";
          const serviceRadiusLabel = matchedArea
            ? `Serves ${matchedArea.name} & Greater Manchester`
            : "Serves Greater Manchester";
          const catSlug = vendor.categoryId ? slugById.get(vendor.categoryId) : undefined;
          const categoryLabel = catSlug
            ? (labelBySlug.get(catSlug) ?? "Other Local Services")
            : "Other Local Services";
          const catMeta =
            categories.find((c) => c.slug === catSlug) ??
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

          return {
            id: vendor.slug,
            ownerUserId: vendor.userId as string,
            photos: vendor.galleryImages ?? [],
            address: undefined,
            lat: undefined,
            lng: undefined,
            initials,
            name: vendor.businessName,
            categorySlug: (catMeta?.slug ?? "other-local-services") as ServiceCategorySlug,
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
            bannerVar: "var(--sv-mint)",
            rating: vendor.ratingAvg,
            reviews: vendor.ratingCount,
            duration: `${services[0]?.durationMinutes ?? 60} mins`,
            tags: [categoryLabel, areaName],
            startingPrice: Number(
          (
            computeFee(money(lowestPriceMinor), getFeeConfig()).customerTotal.amountMinor / 100
          ).toFixed(2),
        ),
            avatarColorClass: "bg-leaf-800 text-cream",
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
          } satisfies ServiceProvider;
        })
        .filter(matchesLocation);
    } catch (err) {
      logger.warn("failed to load providers for location", { locationName, err: String(err) });
    }

    const seen = new Set<string>();
    const combined: ServiceProvider[] = [];
    for (const list of [liveProviders, realProviders, mockAll.filter(matchesLocation)]) {
      for (const p of list) {
        if (seen.has(p.id)) continue;
        seen.add(p.id);
        combined.push(p);
        if (combined.length >= limit) return combined;
      }
    }
    return combined;
  },
);
