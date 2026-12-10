import { NextResponse } from "next/server";
import { z } from "zod";
import { desc, getDb, liveListings } from "@servyn/db";
import { createCatalogRepository, resolveAreaCoords } from "@servyn/domain-catalog";
import { getCurrentIdentity } from "@/lib/auth";
import { createApiLogger, enforceRateLimit } from "@/lib/api-guard";
import { loadMarketplaceStatsMap } from "@/lib/marketplace-stats";
import { coarsenCoordinate } from "@/lib/public-location";

const logger = createApiLogger("api.marketplace.listings");

const CreateListingSchema = z.object({
  kind: z.enum(["service", "product"]),
  title: z.string().trim().min(2).max(120),
  /** Canonical category slug (from GET /api/v1/categories). */
  category: z.string().trim().min(2).max(80),
  /** Area name or slug (from GET /api/v1/locations). */
  area: z.string().trim().min(2).max(80).default("Manchester"),
  address: z.string().trim().max(200).optional(),
  description: z.string().trim().min(4).max(2000),
  priceMinor: z.number().int().min(100).max(5_000_000),
  bulkPriceMinor: z.number().int().min(100).max(5_000_000).optional(),
  minBulkQty: z.number().int().min(2).max(1000).optional(),
  durationMins: z.number().int().min(15).max(720).optional(),
  stock: z.number().int().min(0).max(100_000).optional(),
  unit: z.string().trim().max(40).optional(),
  photos: z.array(z.string().max(400_000)).max(4).default([]),
});

async function resolveCoords(
  area: string,
  address?: string,
): Promise<{ lat: number; lng: number } | null> {
  // Area center from the locations table (data, not code — AD-40).
  const fallback =
    (await resolveAreaCoords(createCatalogRepository(getDb()), area))?.center ?? null;
  if (!address?.trim()) return fallback;
  try {
    const q = encodeURIComponent(`${address.trim()}, ${area}, Greater Manchester, UK`);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${q}`,
      {
        headers: { "User-Agent": "ServynMarketplace/1.0" },
        signal: controller.signal,
      },
    );
    clearTimeout(timer);
    if (!res.ok) return fallback;
    const rows = (await res.json()) as Array<{ lat?: string; lon?: string }>;
    const first = rows[0];
    const lat = first?.lat ? Number.parseFloat(first.lat) : Number.NaN;
    const lng = first?.lon ? Number.parseFloat(first.lon) : Number.NaN;
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      return { lat, lng };
    }
    return fallback;
  } catch (error) {
    // Geocoding is best-effort; the area center remains the fallback.
    logger.warn("address geocode failed; using area center", {
      error: error instanceof Error ? error.message : "unknown",
    });
    return fallback;
  }
}

function slugify(input: string): string {
  return (
    input
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 50) || "servyn-listing"
  );
}

export async function GET(): Promise<NextResponse> {
  try {
    const db = getDb();
    const rows = await db.select().from(liveListings).orderBy(desc(liveListings.createdAt));
    const statsMap = await loadMarketplaceStatsMap(rows);

    return NextResponse.json({
      ok: true,
      listings: rows.map((r) => {
        const stats = statsMap.get(r.id);
        const { address: _address, lat, lng, ...publicRow } = r;
        void _address;
        return {
          ...publicRow,
          address: null,
          lat: coarsenCoordinate(lat) ?? null,
          lng: coarsenCoordinate(lng) ?? null,
          soldCount: stats?.soldCount ?? 0,
          reviewCount: stats?.reviewCount ?? 0,
          avgRating: stats?.avgRating ?? 0,
          bookedSlots: stats?.bookedSlots ?? [],
          createdAt: r.createdAt.toISOString(),
        };
      }),
    });
  } catch (error) {
    logger.error("listings read failed", {
      error: error instanceof Error ? error.message : "unknown",
    });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Could not load listings" } },
      { status: 500 },
    );
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  const current = await getCurrentIdentity();
  if (!current) {
    return NextResponse.json(
      { ok: false, error: { code: "UNAUTHORIZED", message: "Sign in required to publish" } },
      { status: 401 },
    );
  }
  const rateLimited = await enforceRateLimit("api", current.identity.user.id);
  if (rateLimited) return rateLimited;

  const body: unknown = await request.json().catch(() => null);
  const parsed = CreateListingSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: { code: "VALIDATION_ERROR", message: "Invalid listing details" } },
      { status: 400 },
    );
  }

  const v = parsed.data;
  const user = current.identity.user;
  const ownerName =
    current.identity.vendorProfile?.businessName ||
    current.identity.customerProfile?.displayName ||
    user.email.split("@")[0] ||
    "Servyn Provider";

  // Validate the category against the canonical taxonomy (kind-scoped).
  const catalogRepo = createCatalogRepository(getDb());
  const bySlug = await catalogRepo.findCategoryBySlug(v.category);
  const resolvedCategory =
    bySlug && bySlug.kind === v.kind
      ? bySlug
      : (await catalogRepo.listCategories(v.kind)).find(
          (row) => row.name.toLowerCase() === v.category.toLowerCase(),
        );

  if (!resolvedCategory) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "NOT_FOUND",
          message: "Unknown category for this listing kind",
          details: { code: "CATEGORY_NOT_FOUND" },
        },
      },
      { status: 400 },
    );
  }
  if (!resolvedCategory.active) {
    return NextResponse.json(
      {
        ok: false,
        error: { code: "CONFLICT", message: "That category is not currently accepting listings" },
      },
      { status: 409 },
    );
  }

  // Validate the area against the locations table.
  const areaLocation = await resolveAreaCoords(catalogRepo, v.area);
  if (!areaLocation) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "NOT_FOUND",
          message: "Unknown service area",
          details: { code: "AREA_NOT_FOUND" },
        },
      },
      { status: 400 },
    );
  }

  return insertListing(
    v,
    user,
    ownerName,
    resolvedCategory.id as string,
    resolvedCategory.name,
    areaLocation.name,
  );
}

async function insertListing(
  v: {
    title: string;
    kind: "service" | "product";
    area: string;
    address?: string;
    description: string;
    priceMinor: number;
    bulkPriceMinor?: number;
    minBulkQty?: number;
    durationMins?: number;
    stock?: number;
    unit?: string;
    photos: string[];
  },
  user: { id: string },
  ownerName: string,
  categoryId: string,
  categoryName: string,
  areaName: string,
): Promise<NextResponse> {
  const id = `${v.kind === "service" ? "svc" : "prd"}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const slug = `${slugify(v.title)}-${Date.now().toString(36).slice(-5)}`;

  try {
    const coords = await resolveCoords(areaName, v.address);
    const db = getDb();
    const [inserted] = await db
      .insert(liveListings)
      .values({
        id,
        kind: v.kind,
        ownerUserId: user.id,
        ownerName,
        slug,
        title: v.title,
        categoryId,
        category: categoryName,
        area: areaName,
        address: v.address?.trim() || null,
        lat: coords?.lat ?? null,
        lng: coords?.lng ?? null,
        description: v.description,
        priceMinor: v.priceMinor,
        bulkPriceMinor: v.bulkPriceMinor ?? null,
        minBulkQty: v.minBulkQty ?? null,
        durationMins: v.durationMins ?? null,
        stock: v.stock ?? null,
        unit: v.unit ?? null,
        photos: v.photos,
      })
      .returning();

    return NextResponse.json(
      {
        ok: true,
        listing: {
          ...inserted,
          createdAt: inserted?.createdAt.toISOString() ?? new Date().toISOString(),
        },
      },
      { status: 201 },
    );
  } catch (error) {
    logger.error("listing insert failed", {
      userId: user.id,
      error: error instanceof Error ? error.message : "unknown",
    });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Could not save listing" } },
      { status: 500 },
    );
  }
}
