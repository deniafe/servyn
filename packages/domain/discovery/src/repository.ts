import "server-only";
import { and, eq } from "drizzle-orm";
import {
  findServiceForEmbeddingQuery,
  listingEmbeddings,
  semanticSearchListings,
  type DbExecutor,
  type ListingEmbeddingRow,
  type NewListingEmbeddingRow,
  type ServiceEmbeddingSourceRow,
} from "@servyn/db";
import { asListingEmbeddingId, newUlid, type ListingEmbeddingId } from "@servyn/core";
import type { ServiceSearchResultDto } from "@servyn/shared";
import { EmbeddingEntityTypeSchema, type EmbeddingEntityType } from "./schema";

// ── Domain type ───────────────────────────────────────────────────────────────

export interface ListingEmbedding {
  id: ListingEmbeddingId;
  entityType: EmbeddingEntityType;
  entityId: string;
  model: string;
  embedding: number[];
  updatedAt: Date;
}

export interface SemanticSearchOpts {
  queryEmbedding: number[];
  topK: number;
  geoPoint: { lat: number; lng: number } | null;
  radiusMeters?: number | undefined;
  categorySlug?: string | undefined;
  verifiedOnly?: boolean | undefined;
}

function coarsen(value: number | null | undefined): number | null {
  if (value == null || !Number.isFinite(value)) return null;
  return Math.round(value * 100) / 100;
}

// ── Mapper ────────────────────────────────────────────────────────────────────

export function mapListingEmbedding(row: ListingEmbeddingRow): ListingEmbedding {
  return {
    id: asListingEmbeddingId(row.id),
    entityType: EmbeddingEntityTypeSchema.parse(row.entityType),
    entityId: row.entityId,
    model: row.model,
    embedding: row.embedding,
    updatedAt: row.updatedAt,
  };
}

// ── Repository factory ────────────────────────────────────────────────────────

export function createDiscoveryRepository(executor: DbExecutor) {
  return {
    async upsertEmbedding(data: Omit<NewListingEmbeddingRow, "id">): Promise<ListingEmbedding> {
      // Upsert: replace existing embedding for the same entity+model
      const existing = await executor
        .select()
        .from(listingEmbeddings)
        .where(
          and(
            eq(listingEmbeddings.entityType, data.entityType),
            eq(listingEmbeddings.entityId, data.entityId),
            eq(listingEmbeddings.model, data.model),
          ),
        )
        .limit(1);

      if (existing[0]) {
        const [row] = await executor
          .update(listingEmbeddings)
          .set({ embedding: data.embedding, updatedAt: new Date() })
          .where(eq(listingEmbeddings.id, existing[0].id))
          .returning();
        if (!row) throw new Error("Upsert embedding returned no row");
        return mapListingEmbedding(row);
      }

      const id = newUlid();
      const [row] = await executor
        .insert(listingEmbeddings)
        .values({ ...data, id })
        .returning();
      if (!row) throw new Error("Insert embedding returned no row");
      return mapListingEmbedding(row);
    },

    async findEmbeddingByEntity(
      entityType: EmbeddingEntityType,
      entityId: string,
      model: string,
    ): Promise<ListingEmbedding | null> {
      const [row] = await executor
        .select()
        .from(listingEmbeddings)
        .where(
          and(
            eq(listingEmbeddings.entityType, entityType),
            eq(listingEmbeddings.entityId, entityId),
            eq(listingEmbeddings.model, model),
          ),
        )
        .limit(1);
      return row ? mapListingEmbedding(row) : null;
    },

    async semanticSearch(opts: SemanticSearchOpts): Promise<ServiceSearchResultDto[]> {
      const rows = await semanticSearchListings(executor, opts);
      return rows.map((row) => ({
        serviceId: row.serviceId,
        serviceTitle: row.serviceTitle,
        serviceDescription: row.serviceDescription ?? null,
        priceMinor: row.priceMinor,
        durationMinutes: row.durationMinutes,
        categorySlug: row.categorySlug,
        categoryName: row.categoryName,
        vendorSlug: row.vendorSlug,
        vendorName: row.vendorName,
        ratingAvg: row.ratingAvgStored > 0 ? row.ratingAvgStored / 100 : null,
        ratingCount: row.ratingCount,
        verificationStatus: row.verificationStatus,
        area: null,
        lat: coarsen(row.vendorLat),
        lng: coarsen(row.vendorLng),
        tsRank: null,
      }));
    },

    async findServiceForEmbedding(serviceId: string): Promise<ServiceEmbeddingSourceRow | null> {
      return findServiceForEmbeddingQuery(executor, serviceId);
    },
  };
}

export type DiscoveryRepository = ReturnType<typeof createDiscoveryRepository>;
