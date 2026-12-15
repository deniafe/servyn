import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { auth } from "@clerk/nextjs/server";
import { eq, getDb, inArray, liveInvoices, liveListings, or, users } from "@servyn/db";
import {
  createVendorRepository,
  createCatalogRepository,
  findClosestArea,
} from "@servyn/domain-catalog";
import { createFavouritesRepository } from "@servyn/domain-booking";
import { asUserId, asVendorId } from "@servyn/core";
import { createApiLogger } from "@/lib/api-guard";

const logger = createApiLogger("services.slug.page");
import { SiteFooter } from "@/components/home/SiteFooter";
import { SiteHeader } from "@/components/home/SiteHeader";
import { ServiceProviderDetail } from "@/components/services/ServiceProviderDetail";
import { CategoryPageView } from "@/components/seo/CategoryPageView";
import { JsonLdScript } from "@/components/seo/JsonLdScript";
import {
  buildBreadcrumbSchema,
  buildLocalBusinessSchema,
  buildServiceSchema,
} from "@/lib/seo/json-ld";
import { buildMetadata, SITE_URL } from "@/lib/seo/metadata";
import { getCategoryTree } from "@/lib/data/taxonomy";
import { loadAllProvidersForCategory } from "@/lib/data/category-providers";
import {
  getServiceProviderBySlug,
  listAllServiceProviderSlugs,
  type ServiceCategorySlug,
  type ServiceProvider,
} from "@/lib/data/services";
import { SERVICE_PROVIDERS } from "@/lib/mock-services";
import { loadMarketplaceStatsMap } from "@/lib/marketplace-stats";
import { coarsenCoordinate } from "@/lib/public-location";

// ─── Layer 3: resolve a real vendor_profiles + services row ──────────────────

async function resolveRealVendorProvider(slug: string): Promise<ServiceProvider | null> {
  try {
    const db = getDb();
    const vendorRepo = createVendorRepository(db);
    const catalogRepo = createCatalogRepository(db);

    const vendor = await vendorRepo.findVendorProfileBySlug(slug);
    if (!vendor) return null;

    const [ownerRow] = await db
      .select({ status: users.status })
      .from(users)
      .where(eq(users.id, vendor.userId as string))
      .limit(1);
    if (ownerRow && ownerRow.status !== "active") return null;

    const [services, locations] = await Promise.all([
      vendorRepo.findActiveServicesByVendorId(vendor.id as string),
      catalogRepo.listLocations(true),
    ]);
    if (services.length === 0) return null; // only surface vendors who have at least one active service

    const matchedArea = findClosestArea(locations, vendor.serviceAreaCenter);
    const areaName = matchedArea?.name ?? "Manchester";
    const serviceRadiusLabel = matchedArea
      ? `Serves ${matchedArea.name} & Greater Manchester`
      : "Serves Greater Manchester";

    // Resolve category name
    let categorySlug: ServiceCategorySlug = "other-local-services";
    let categoryLabel = "Other Local Services";
    if (vendor.categoryId) {
      const cat = await catalogRepo.findCategoryById(vendor.categoryId);
      if (cat) {
        categorySlug = cat.slug as ServiceCategorySlug;
        categoryLabel = cat.name;
      }
    }

    // Build booked slots from live invoices (by ownerUserId)
    const statsMap = await loadMarketplaceStatsMap([
      {
        id: vendor.id as string,
        kind: "service",
        ownerUserId: vendor.userId as string,
        ownerName: vendor.businessName,
        title: services[0]?.title ?? vendor.businessName,
        vendorId: vendor.id as string,
      },
    ]);
    const stats = statsMap.get(vendor.id as string);

    const templateAvailability = SERVICE_PROVIDERS[0]?.availability ?? [];

    const initials = vendor.businessName
      .split(/\s+/)
      .map((w) => w[0] ?? "")
      .join("")
      .slice(0, 2)
      .toUpperCase();

    const lowestPriceMinor = services.reduce(
      (min, s) => Math.min(min, s.price.amountMinor),
      services[0]!.price.amountMinor,
    );

    return {
      id: vendor.slug,
      ownerUserId: vendor.userId as string,
      photos: vendor.galleryImages ?? [],
      address: undefined,
      lat: undefined,
      lng: undefined,
      initials: initials || "SV",
      name: vendor.businessName,
      categorySlug,
      categoryLabel,
      area: areaName,
      distance: areaName,
      tagline: services[0]?.title ?? vendor.businessName,
      about: vendor.description ?? "",
      joinedLabel: `Active since ${vendor.createdAt.getFullYear()}`,
      completedBookings: stats?.soldCount ?? 0,
      serviceRadiusLabel,
      mapPinPosition: { xPercent: 50, yPercent: 50 },
      nextSlot: "Available this week",
      slots: ["10:30", "13:30", "15:00"],
      bookedSlots: stats?.bookedSlots ?? [],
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
      keywords: [vendor.businessName, categoryLabel, areaName],
      offerings: services.map((s) => ({
        id: s.id as string,
        name: s.title,
        description: s.description ?? "",
        duration: `${s.durationMinutes} mins`,
        price: Number((s.price.amountMinor / 100).toFixed(2)),
        bookingModel: s.bookingModel,
        isRealService: true,
      })),
      ratingBreakdown: stats?.ratingBreakdown ?? [
        { stars: 5, count: 0 },
        { stars: 4, count: 0 },
        { stars: 3, count: 0 },
        { stars: 2, count: 0 },
        { stars: 1, count: 0 },
      ],
      reviewList: stats?.reviewList ?? [],
      availability: templateAvailability,
      vendorProfileId: vendor.id as string,
    };
  } catch (err) {
    logger.warn("failed to resolve vendor profile", { slug, err: String(err) });
    return null;
  }
}

const resolveProvider = cache(async (slug: string): Promise<ServiceProvider | null> => {
  // Layer 1: mock static providers
  const staticProvider = await getServiceProviderBySlug(slug, true);
  if (staticProvider) {
    try {
      const db = getDb();
      const paidInvs = await db
        .select({
          agreedDate: liveInvoices.agreedDate,
          providerName: liveInvoices.providerName,
        })
        .from(liveInvoices)
        .where(inArray(liveInvoices.status, ["paid_held", "delivered", "released"]));
      const nameLower = staticProvider.name.trim().toLowerCase();
      const bookedSlots = Array.from(
        new Set(
          paidInvs
            .filter((i) => i.providerName.trim().toLowerCase() === nameLower && i.agreedDate)
            .map((i) => i.agreedDate!.trim()),
        ),
      );
      return { ...staticProvider, bookedSlots };
    } catch (err) {
      logger.warn("failed to load invoice slots for static provider", { slug, err: String(err) });
      return staticProvider;
    }
  }

  // Layer 2: live_listings (demo flow)
  try {
    const db = getDb();
    const [row] = await db
      .select()
      .from(liveListings)
      .where(or(eq(liveListings.slug, slug), eq(liveListings.id, slug)))
      .limit(1);

    if (row && row.kind === "service") {
      const statsMap = await loadMarketplaceStatsMap([row]);
      const stats = statsMap.get(row.id);
      const templateAvailability = SERVICE_PROVIDERS[0]?.availability ?? [];
      const initials = row.ownerName
        .split(/\s+/)
        .map((w) => w[0] ?? "")
        .join("")
        .slice(0, 2)
        .toUpperCase();

      return {
        id: row.slug,
        ownerUserId: row.ownerUserId,
        photos: Array.isArray(row.photos) ? row.photos : [],
        address: undefined,
        lat: coarsenCoordinate(row.lat),
        lng: coarsenCoordinate(row.lng),
        initials: initials || "SV",
        name: row.ownerName,
        categorySlug: "other-local-services" as ServiceCategorySlug,
        categoryLabel: row.category,
        area: row.area,
        distance: "Manchester",
        tagline: row.title,
        about: row.description,
        joinedLabel: "Active provider",
        completedBookings: stats?.soldCount ?? 0,
        serviceRadiusLabel: `Serves ${row.area} & Greater Manchester`,
        mapPinPosition: { xPercent: 50, yPercent: 50 },
        nextSlot: "Available this week",
        slots: ["10:30", "13:30", "15:00"],
        bookedSlots: stats?.bookedSlots ?? [],
        responseTime: "Replies promptly",
        bannerVar: "--sv-mint",
        rating: stats?.avgRating ?? 0,
        reviews: stats?.reviewCount ?? 0,
        duration: `${row.durationMins ?? 60} mins`,
        tags: [row.category, row.area],
        startingPrice: Number((row.priceMinor / 100).toFixed(2)),
        avatarColorClass: "bg-leaf-800",
        bannerBgClass: "bg-mint",
        availableThisWeek: true,
        verified: true,
        recommendedOrder: 0,
        keywords: [row.title, row.category, row.area],
        offerings: [
          {
            id: row.id,
            name: row.title,
            description: row.description,
            duration: `${row.durationMins ?? 60} mins`,
            price: Number((row.priceMinor / 100).toFixed(2)),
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
    }
  } catch (err) {
    logger.warn("failed to resolve live listing provider", { slug, err: String(err) });
  }

  // Layer 3: real vendor_profiles rows (U07)
  return resolveRealVendorProvider(slug);
});

export async function generateStaticParams() {
  // Include active service categories, mock provider slugs, and real vendor_profiles slugs
  const [tree, mockSlugs] = await Promise.all([
    getCategoryTree("service").catch(() => []),
    listAllServiceProviderSlugs(),
  ]);
  const seen = new Set<string>();
  const params: Array<{ slug: string }> = [];

  for (const node of tree) {
    if (node.active && !seen.has(node.slug)) {
      seen.add(node.slug);
      params.push({ slug: node.slug });
    }
  }
  for (const entry of mockSlugs) {
    if (!seen.has(entry.slug)) {
      seen.add(entry.slug);
      params.push(entry);
    }
  }
  try {
    const db = getDb();
    const vendorRepo = createVendorRepository(db);
    const vendorSlugs = await vendorRepo.listAllVendorSlugs();
    for (const s of vendorSlugs) {
      if (!seen.has(s)) {
        seen.add(s);
        params.push({ slug: s });
      }
    }
  } catch {
    // Degrade gracefully when DB is unavailable at static-gen time
  }
  return params;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;

  // Category page (/services/[category]) takes precedence when slug matches an active service category
  const tree = await getCategoryTree("service").catch(() => []);
  const categoryNode = tree.find((n) => n.slug === slug && n.active);
  if (categoryNode) {
    const providers = await loadAllProvidersForCategory(slug, 8);
    return buildMetadata({
      title: `${categoryNode.name} in Manchester — Servyn`,
      description:
        categoryNode.description ??
        `Find verified ${categoryNode.name} providers across Manchester. Browse profiles, compare prices, and book with protected payment.`,
      canonical: `${SITE_URL}/services/${slug}`,
      noindex: providers.length < 2,
    });
  }

  const provider = await resolveProvider(slug);
  if (!provider) {
    return {
      title: "Service Provider Not Found — Servyn",
    };
  }
  return buildMetadata({
    title: `${provider.name} — ${provider.categoryLabel} in ${provider.area} | Servyn`,
    description: (provider.about || provider.tagline).slice(0, 160),
    canonical: `${SITE_URL}/services/${slug}`,
    ogType: "website",
  });
}

export default async function ServiceProviderPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  const tree = await getCategoryTree("service").catch(() => []);
  const categoryNode = tree.find((n) => n.slug === slug && n.active);
  if (categoryNode) {
    const providers = await loadAllProvidersForCategory(slug, 8);
    return <CategoryPageView categoryNode={categoryNode} providers={providers} />;
  }

  const provider = await resolveProvider(slug);

  if (!provider) {
    notFound();
  }

  // U18: check whether the signed-in user has saved this vendor.
  // Uses auth() (non-throwing) so unauthenticated visitors still see the page.
  // The vendor profile ID comes from provider.vendorProfileId (set by
  // resolveRealVendorProvider) — no second DB lookup needed.
  let initialSaved = false;
  const vendorProfileId = provider.vendorProfileId;
  try {
    const session = await auth();
    if (session.userId && vendorProfileId) {
      const db = getDb();
      const favRepo = createFavouritesRepository(db);
      initialSaved = await favRepo.isFavourited(
        asUserId(session.userId),
        asVendorId(vendorProfileId),
      );
    }
  } catch {
    // Degrade gracefully — heart starts unsaved
  }

  const vendorSchemaInput = {
    name: provider.name,
    description: (provider.about || provider.tagline).slice(0, 300),
    url: `${SITE_URL}/services/${slug}`,
    areaServed: provider.serviceRadiusLabel ?? `${provider.area} & Greater Manchester`,
    priceRange: `From £${provider.startingPrice}`,
    reviewCount: provider.reviews,
    ratingValue: provider.rating,
    category: provider.categoryLabel,
  };

  const serviceSchemas = provider.offerings.slice(0, 10).map((offering) =>
    buildServiceSchema(vendorSchemaInput, {
      name: offering.name,
      description: offering.description,
      price: offering.price,
      currency: "GBP",
    }),
  );

  const schemas = [
    buildBreadcrumbSchema([
      { name: "Home", url: SITE_URL },
      { name: "Services", url: `${SITE_URL}/services` },
      { name: provider.name, url: `${SITE_URL}/services/${slug}` },
    ]),
    buildLocalBusinessSchema(vendorSchemaInput),
    ...serviceSchemas,
  ];

  return (
    <div id="top" className="flex min-h-screen flex-col bg-cream text-ink">
      <SiteHeader />
      <JsonLdScript schema={schemas} />

      <main className="flex-1 pt-[var(--sv-hdr-h)]">
        <ServiceProviderDetail
          provider={provider}
          initialSaved={initialSaved}
          vendorProfileId={vendorProfileId}
        />
      </main>

      <SiteFooter />
    </div>
  );
}
