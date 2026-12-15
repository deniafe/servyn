import "server-only";
import { and, asc, desc, eq, gte, ilike, lte, or, sql } from "drizzle-orm";
import type { DbExecutor } from "@servyn/db";
import { availabilityRules, availabilityExceptions, categories, services, users, vendorProfiles } from "@servyn/db";
import type { ServiceSearchParams, ServiceSearchResultDto } from "@servyn/shared";

/** Default search radius when a geo point is provided (10 km). */
const DEFAULT_RADIUS_METERS = 10_000;

/**
 * Coarsen a coordinate to 2 decimal places (~1.1 km) for privacy.
 * Returns null when the value is null/undefined/non-finite.
 */
function coarsen(value: number | null | undefined): number | null {
  if (value == null || !Number.isFinite(value)) return null;
  return Math.round(value * 100) / 100;
}

export interface SearchServicesResult {
  results: ServiceSearchResultDto[];
  total: number;
}

/**
 * Run a Postgres FTS + PostGIS + structured-filter search over active services.
 *
 * All clauses are optional and are only applied when the corresponding
 * param is present. Ordering falls back to `ratingAvg DESC` when no
 * free-text query is supplied.
 *
 * The `availableThisWeek` param applies a lightweight heuristic: vendors who
 * have at least one availability_rule covering a weekday in the next 7 days
 * and no unavailable exception blanketing every such day. Full slot computation
 * is performed at booking time (U13). See AD-43.
 */
export interface SearchServicesOptions {
  /** Optional OR-tolerant keywords for natural-language fallback searches. */
  keywords?: string[];
}

export async function searchServices(
  db: DbExecutor,
  params: ServiceSearchParams,
  geoPoint: { lat: number; lng: number } | null,
  options?: SearchServicesOptions,
): Promise<SearchServicesResult> {
  const offset = (params.page - 1) * params.limit;

  // ── WHERE clauses ──────────────────────────────────────────────────────────
  const where = [
    // Always: active listings from active (non-suspended/non-deleted) users only
    eq(services.listingStatus, "active"),
    eq(users.status, "active"),
  ];

  // Full-text search with case-insensitive substring fallback, or OR-tolerant keyword list
  const cleanKeywords = (options?.keywords ?? [])
    .map((k) => k.trim())
    .filter((k) => k.length >= 2);

  if (cleanKeywords.length > 0) {
    const keywordClauses = cleanKeywords.flatMap((kw) => {
      const pattern = `%${kw}%`;
      return [
        sql`${services.searchVector} @@ plainto_tsquery('english', ${kw})`,
        ilike(services.title, pattern),
        ilike(services.description, pattern),
        ilike(vendorProfiles.businessName, pattern),
        sql`EXISTS (SELECT 1 FROM categories c WHERE c.id = ${services.categoryId} AND c.name ILIKE ${pattern})`,
      ];
    });
    const orClause = or(...keywordClauses);
    if (orClause) {
      where.push(orClause);
    }
  } else if (params.q && params.q.trim().length > 0) {
    const q = params.q.trim();
    const pattern = `%${q}%`;
    const matchClause = or(
      sql`${services.searchVector} @@ plainto_tsquery('english', ${q})`,
      ilike(services.title, pattern),
      ilike(services.description, pattern),
      ilike(vendorProfiles.businessName, pattern),
    );
    if (matchClause) {
      where.push(matchClause);
    }
  }

  // Category filter: resolve slug → id via sub-select
  if (params.category) {
    where.push(
      sql`${services.categoryId} = (
        SELECT id FROM categories WHERE slug = ${params.category} LIMIT 1
      )`,
    );
  }

  // Price ceiling
  if (params.maxPrice !== undefined && params.maxPrice > 0) {
    where.push(lte(services.priceMinor, params.maxPrice));
  }

  // Verified vendors only
  if (params.verifiedOnly) {
    where.push(eq(vendorProfiles.verificationStatus, "verified"));
  }

  // Minimum rating (stored as integer × 100 in DB)
  if (params.minRating !== undefined && params.minRating > 0) {
    where.push(gte(vendorProfiles.ratingAvg, Math.round(params.minRating * 100)));
  }

  // availableThisWeek heuristic (U11):
  // Include only services whose vendor has at least one day D in [today, today+6]
  // where:
  //   1. An availability_rule matches D's weekday and its effective range covers D, AND
  //   2. No availability_exception of kind = 'unavailable' exists for D.
  //
  // NOTE: This is intentionally a lightweight heuristic — it checks rule presence,
  // not full slot computation. Vendors with rules covering this week but fully
  // booked will still appear. The authoritative slot gate is in the booking flow
  // (U13). Using full slot computation here would cause an N+1 fan-out per search
  // result and add hundreds of ms per query. (AD-43)
  if (params.availableThisWeek) {
    const today = new Date();
    const weekDays: Array<{ dayIso: string; weekday: number }> = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(today.getTime() + i * 24 * 60 * 60 * 1000);
      weekDays.push({
        dayIso: d.toISOString().slice(0, 10),
        weekday: d.getUTCDay(),
      });
    }

    const dayValuesSql = sql.join(
      weekDays.map((w) => sql`(${w.dayIso}::date, ${w.weekday}::int)`),
      sql`, `,
    );

    where.push(
      sql`EXISTS (
        SELECT 1
        FROM (VALUES ${dayValuesSql}) AS w(day_date, wd)
        WHERE EXISTS (
          SELECT 1 FROM ${availabilityRules}
          WHERE ${availabilityRules.vendorId} = ${vendorProfiles.id}
            AND ${availabilityRules.weekday} = w.wd
            AND (${availabilityRules.effectiveFrom} IS NULL OR DATE(${availabilityRules.effectiveFrom}) <= w.day_date)
            AND (${availabilityRules.effectiveTo} IS NULL OR DATE(${availabilityRules.effectiveTo}) >= w.day_date)
        )
        AND NOT EXISTS (
          SELECT 1 FROM ${availabilityExceptions}
          WHERE ${availabilityExceptions.vendorId} = ${vendorProfiles.id}
            AND ${availabilityExceptions.kind} = 'unavailable'
            AND DATE(${availabilityExceptions.date}) = w.day_date
        )
      )`,
    );
  }

  // PostGIS radius (serviceArea geometry on vendor_profiles)
  if (geoPoint) {
    where.push(
      sql`ST_DWithin(
        ${vendorProfiles.serviceArea}::geography,
        ST_SetSRID(ST_MakePoint(${geoPoint.lng}, ${geoPoint.lat}), 4326)::geography,
        ${DEFAULT_RADIUS_METERS}
      )`,
    );
  }

  // ── ORDER BY ───────────────────────────────────────────────────────────────
  const hasQuery = !!params.q?.trim();
  const sortBy = params.sortBy ?? (hasQuery ? "relevance" : "rating");

  const orderClause =
    sortBy === "relevance" && hasQuery
      ? desc(
          sql`ts_rank(${services.searchVector}, plainto_tsquery('english', ${params.q!.trim()}))`,
        )
      : sortBy === "price_asc"
        ? asc(services.priceMinor)
        : sortBy === "price_desc"
          ? desc(services.priceMinor)
          : sql`${vendorProfiles.ratingAvg} DESC NULLS LAST`;

  // ── Build columns ──────────────────────────────────────────────────────────
  const tsRankExpr = hasQuery
    ? sql<number>`ts_rank(${services.searchVector}, plainto_tsquery('english', ${params.q!.trim()}))`
    : sql<number>`NULL`;

  // ── Main query + count query in parallel ───────────────────────────────────
  const [rows, countRows] = await Promise.all([
    db
      .select({
        serviceId: services.id,
        serviceTitle: services.title,
        serviceDescription: services.description,
        priceMinor: services.priceMinor,
        durationMinutes: services.durationMinutes,
        categoryId: services.categoryId,
        vendorSlug: vendorProfiles.slug,
        vendorName: vendorProfiles.businessName,
        ratingAvgStored: vendorProfiles.ratingAvg,
        ratingCount: vendorProfiles.ratingCount,
        verificationStatus: vendorProfiles.verificationStatus,
        vendorLat: sql<number | null>`ST_Y(ST_Centroid(${vendorProfiles.serviceArea}))`,
        vendorLng: sql<number | null>`ST_X(ST_Centroid(${vendorProfiles.serviceArea}))`,
        tsRank: tsRankExpr,
      })
      .from(services)
      .innerJoin(vendorProfiles, eq(services.vendorId, vendorProfiles.id))
      .innerJoin(users, eq(vendorProfiles.userId, users.id))
      .where(and(...where))
      .orderBy(orderClause)
      .limit(params.limit)
      .offset(offset),
    db
      .select({ total: sql<number>`count(*)::int` })
      .from(services)
      .innerJoin(vendorProfiles, eq(services.vendorId, vendorProfiles.id))
      .innerJoin(users, eq(vendorProfiles.userId, users.id))
      .where(and(...where)),
  ]);

  const total = countRows[0]?.total ?? 0;

  // ── Category name lookup ───────────────────────────────────────────────────
  const categoryIds = [...new Set(rows.map((r) => r.categoryId))];
  const categoryRows =
    categoryIds.length > 0
      ? await db
          .select({ id: categories.id, slug: categories.slug, name: categories.name })
          .from(categories)
          .where(
            sql`${categories.id} = ANY(ARRAY[${sql.join(
              categoryIds.map((id) => sql`${id}`),
              sql`, `,
            )}]::text[])`,
          )
      : [];

  const categoryById = new Map(categoryRows.map((c) => [c.id, c]));

  // ── Map to DTOs ────────────────────────────────────────────────────────────
  const results: ServiceSearchResultDto[] = rows.map((row) => {
    const cat = categoryById.get(row.categoryId);
    return {
      serviceId: row.serviceId,
      serviceTitle: row.serviceTitle,
      serviceDescription: row.serviceDescription ?? null,
      priceMinor: row.priceMinor,
      durationMinutes: row.durationMinutes,
      categorySlug: cat?.slug ?? "",
      categoryName: cat?.name ?? "",
      vendorSlug: row.vendorSlug,
      vendorName: row.vendorName,
      ratingAvg: row.ratingAvgStored > 0 ? row.ratingAvgStored / 100 : null,
      ratingCount: row.ratingCount,
      verificationStatus: row.verificationStatus,
      area: null, // area name is not on vendor_profiles; populated from location lookup in U11
      lat: coarsen(row.vendorLat),
      lng: coarsen(row.vendorLng),
      tsRank: row.tsRank ?? null,
    };
  });

  return { results, total };
}
