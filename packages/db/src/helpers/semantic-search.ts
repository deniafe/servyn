import "server-only";
import { and, eq, sql, type SQL } from "drizzle-orm";
import type { DbExecutor } from "../client";
import { categories, services } from "../schema/catalog";
import { listingEmbeddings } from "../schema/discovery";
import { vendorProfiles } from "../schema/identity";

export interface RawSemanticSearchRow {
  serviceId: string;
  serviceTitle: string;
  serviceDescription: string | null;
  priceMinor: number;
  durationMinutes: number;
  categorySlug: string;
  categoryName: string;
  vendorSlug: string;
  vendorName: string;
  ratingAvgStored: number;
  ratingCount: number;
  verificationStatus: "unverified" | "pending" | "verified" | "rejected";
  vendorLat: number | null;
  vendorLng: number | null;
  distance: number;
}

export interface SemanticSearchListingsOpts {
  queryEmbedding: number[];
  topK: number;
  geoPoint?: { lat: number; lng: number } | null | undefined;
  radiusMeters?: number | undefined;
  categorySlug?: string | undefined;
  verifiedOnly?: boolean | undefined;
}

const DEFAULT_RADIUS_METERS = 10_000;

/**
 * Execute a pgvector cosine-distance search (`<=>`) joined to active services,
 * vendor profiles, and categories, with optional PostGIS radius filtering.
 */
export async function semanticSearchListings(
  executor: DbExecutor,
  opts: SemanticSearchListingsOpts,
): Promise<RawSemanticSearchRow[]> {
  if (opts.queryEmbedding.length === 0) {
    return [];
  }

  const vectorLiteral = `[${opts.queryEmbedding.join(",")}]`;
  const radiusMeters = opts.radiusMeters ?? DEFAULT_RADIUS_METERS;

  const where: SQL[] = [
    eq(listingEmbeddings.entityType, "service"),
    eq(services.listingStatus, "active"),
  ];

  if (opts.categorySlug) {
    where.push(eq(categories.slug, opts.categorySlug));
  }

  if (opts.verifiedOnly) {
    where.push(eq(vendorProfiles.verificationStatus, "verified"));
  }

  if (opts.geoPoint) {
    where.push(
      sql`ST_DWithin(
        ${vendorProfiles.serviceArea}::geography,
        ST_SetSRID(ST_MakePoint(${opts.geoPoint.lng}, ${opts.geoPoint.lat}), 4326)::geography,
        ${radiusMeters}
      )`,
    );
  }

  const distanceExpr = sql<number>`(${listingEmbeddings.embedding} <=> ${vectorLiteral}::vector)`;

  return executor
    .select({
      serviceId: services.id,
      serviceTitle: services.title,
      serviceDescription: services.description,
      priceMinor: services.priceMinor,
      durationMinutes: services.durationMinutes,
      categorySlug: categories.slug,
      categoryName: categories.name,
      vendorSlug: vendorProfiles.slug,
      vendorName: vendorProfiles.businessName,
      ratingAvgStored: vendorProfiles.ratingAvg,
      ratingCount: vendorProfiles.ratingCount,
      verificationStatus: vendorProfiles.verificationStatus,
      vendorLat: sql<number | null>`ST_Y(ST_Centroid(${vendorProfiles.serviceArea}))`,
      vendorLng: sql<number | null>`ST_X(ST_Centroid(${vendorProfiles.serviceArea}))`,
      distance: distanceExpr,
    })
    .from(listingEmbeddings)
    .innerJoin(services, eq(listingEmbeddings.entityId, services.id))
    .innerJoin(vendorProfiles, eq(services.vendorId, vendorProfiles.id))
    .innerJoin(categories, eq(services.categoryId, categories.id))
    .where(and(...where))
    .orderBy(sql`${listingEmbeddings.embedding} <=> ${vectorLiteral}::vector ASC`)
    .limit(opts.topK);
}

export interface ServiceEmbeddingSourceRow {
  title: string;
  description: string | null;
  categoryName: string;
  listingStatus: "draft" | "active" | "paused" | "deleted" | "flagged" | "edit_requested";
  vendorLat: number | null;
  vendorLng: number | null;
}

/**
 * Fetch the public service + category + vendor centroid coordinates needed
 * to build an embedding document.
 */
export async function findServiceForEmbeddingQuery(
  executor: DbExecutor,
  serviceId: string,
): Promise<ServiceEmbeddingSourceRow | null> {
  const [row] = await executor
    .select({
      title: services.title,
      description: services.description,
      categoryName: categories.name,
      listingStatus: services.listingStatus,
      vendorLat: sql<number | null>`ST_Y(ST_Centroid(${vendorProfiles.serviceArea}))`,
      vendorLng: sql<number | null>`ST_X(ST_Centroid(${vendorProfiles.serviceArea}))`,
    })
    .from(services)
    .innerJoin(categories, eq(services.categoryId, categories.id))
    .innerJoin(vendorProfiles, eq(services.vendorId, vendorProfiles.id))
    .where(eq(services.id, serviceId))
    .limit(1);

  return row ?? null;
}
