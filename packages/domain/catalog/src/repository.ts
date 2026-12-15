import "server-only";
import { and, asc, eq, sql } from "drizzle-orm";
import type { DbExecutor } from "@servyn/db";
import {
  categories,
  locations,
  liveListings,
  products,
  services,
  type CategoryRow,
  type NewCategoryRow,
  type ServiceRow,
  type NewServiceRow,
  type ProductRow,
  type NewProductRow,
} from "@servyn/db";
import {
  asCategoryId,
  asServiceId,
  asProductId,
  asLocationId,
  asVendorId,
  asUserId,
  newUlid,
  type CategoryId,
  type ServiceId,
  type ProductId,
  type LocationId,
  type VendorId,
  type UserId,
  money,
  type Money,
} from "@servyn/core";
import type { CategoryTint, LocationDto } from "@servyn/shared";
import {
  ServiceImagesSchema,
  ProductBulkOptionsSchema,
  ProductImagesSchema,
  type ServiceImages,
  type ProductBulkOptions,
  type ProductImages,
} from "./schema";

// â”€â”€â”€ Domain types â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

export interface Category {
  id: CategoryId;
  parentId: CategoryId | null;
  slug: string;
  name: string;
  kind: "service" | "product";
  trustTier: "standard" | "enhanced";
  description: string | null;
  tint: CategoryTint | null;
  icon: string | null;
  sortOrder: number;
  active: boolean;
  createdAt: Date;
}

export interface Location {
  id: LocationId;
  slug: string;
  name: string;
  kind: "city" | "area";
  parentSlug: string | null;
  center: { lat: number; lng: number };
  active: boolean;
  sortOrder: number;
}

export interface Service {
  id: ServiceId;
  vendorId: VendorId;
  categoryId: CategoryId;
  slug: string;
  title: string;
  description: string | null;
  durationMinutes: number;
  price: Money;
  images: ServiceImages;
  serviceArea: string | null;
  bookingModel: "request" | "instant" | "quote";
  listingStatus: "draft" | "active" | "paused" | "deleted" | "flagged" | "edit_requested";
  createdAt: Date;
  updatedAt: Date;
}

export interface Product {
  id: ProductId;
  sellerId: UserId;
  categoryId: CategoryId;
  slug: string;
  title: string;
  description: string | null;
  price: Money;
  stock: number;
  bulkOptions: ProductBulkOptions;
  images: ProductImages;
  listingStatus: "draft" | "active" | "paused" | "deleted" | "flagged" | "edit_requested";
  createdAt: Date;
  updatedAt: Date;
}

// â”€â”€â”€ Mappers â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

export function mapCategory(row: CategoryRow): Category {
  return {
    id: asCategoryId(row.id),
    parentId:
      row.parentId !== null && row.parentId !== undefined ? asCategoryId(row.parentId) : null,
    slug: row.slug,
    name: row.name,
    kind: row.kind,
    trustTier: row.trustTier,
    description: row.description ?? null,
    tint: (row.tint ?? null) as CategoryTint | null,
    icon: row.icon ?? null,
    sortOrder: row.sortOrder,
    active: row.active,
    createdAt: row.createdAt,
  };
}

interface LocationSelect {
  id: string;
  slug: string;
  name: string;
  kind: "city" | "area";
  parentId: string | null;
  lat: number;
  lng: number;
  active: boolean;
  sortOrder: number;
}

export function mapLocation(row: LocationSelect & { parentSlug: string | null }): Location {
  return {
    id: asLocationId(row.id),
    slug: row.slug,
    name: row.name,
    kind: row.kind,
    parentSlug: row.parentSlug,
    center: { lat: row.lat, lng: row.lng },
    active: row.active,
    sortOrder: row.sortOrder,
  };
}

export function toLocationDto(row: Location): LocationDto {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    kind: row.kind,
    parentSlug: row.parentSlug,
    center: row.center,
    active: row.active,
    sortOrder: row.sortOrder,
  };
}

export function mapService(row: ServiceRow): Service {
  const images =
    row.images !== null && row.images !== undefined ? ServiceImagesSchema.parse(row.images) : [];
  return {
    id: asServiceId(row.id),
    vendorId: asVendorId(row.vendorId),
    categoryId: asCategoryId(row.categoryId),
    slug: row.slug,
    title: row.title,
    description: row.description ?? null,
    durationMinutes: row.durationMinutes,
    price: money(row.priceMinor),
    images,
    serviceArea: row.serviceArea ?? null,
    bookingModel: row.bookingModel,
    listingStatus: row.listingStatus,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function mapProduct(row: ProductRow): Product {
  const bulkOptions =
    row.bulkOptions !== null && row.bulkOptions !== undefined
      ? ProductBulkOptionsSchema.parse(row.bulkOptions)
      : [];
  const images =
    row.images !== null && row.images !== undefined ? ProductImagesSchema.parse(row.images) : [];
  return {
    id: asProductId(row.id),
    sellerId: asUserId(row.sellerId),
    categoryId: asCategoryId(row.categoryId),
    slug: row.slug,
    title: row.title,
    description: row.description ?? null,
    price: money(row.priceMinor),
    stock: row.stock,
    bulkOptions,
    images,
    listingStatus: row.listingStatus,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

// WKT helpers for the PostGIS point center.
export function pointWkt(center: { lat: number; lng: number }): string {
  return `POINT(${center.lng} ${center.lat})`;
}

// â”€â”€â”€ Repository factory â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

export function createCatalogRepository(executor: DbExecutor) {
  return {
    // â”€â”€â”€ Categories â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    async insertCategory(data: Omit<NewCategoryRow, "id">): Promise<Category> {
      const id = newUlid();
      const [row] = await executor
        .insert(categories)
        .values({ ...data, id })
        .returning();
      if (!row) throw new Error("Insert category returned no row");
      return mapCategory(row);
    },

    async findCategoryBySlug(slug: string): Promise<Category | null> {
      const [row] = await executor
        .select()
        .from(categories)
        .where(eq(categories.slug, slug))
        .limit(1);
      return row ? mapCategory(row) : null;
    },

    async findCategoryById(id: string): Promise<Category | null> {
      const [row] = await executor.select().from(categories).where(eq(categories.id, id)).limit(1);
      return row ? mapCategory(row) : null;
    },

    async listCategories(kind?: "service" | "product"): Promise<Category[]> {
      const rows = kind
        ? await executor
            .select()
            .from(categories)
            .where(eq(categories.kind, kind))
            .orderBy(asc(categories.sortOrder), asc(categories.name))
        : await executor
            .select()
            .from(categories)
            .orderBy(asc(categories.sortOrder), asc(categories.name));
      return rows.map(mapCategory);
    },

    async updateCategory(
      id: string,
      patch: Partial<
        Pick<
          Category,
          | "parentId"
          | "slug"
          | "name"
          | "trustTier"
          | "description"
          | "tint"
          | "icon"
          | "sortOrder"
          | "active"
        >
      >,
    ): Promise<Category | null> {
      const [row] = await executor
        .update(categories)
        .set({
          ...(patch.parentId !== undefined ? { parentId: patch.parentId } : {}),
          ...(patch.slug !== undefined ? { slug: patch.slug } : {}),
          ...(patch.name !== undefined ? { name: patch.name } : {}),
          ...(patch.trustTier !== undefined ? { trustTier: patch.trustTier } : {}),
          ...(patch.description !== undefined ? { description: patch.description } : {}),
          ...(patch.tint !== undefined ? { tint: patch.tint } : {}),
          ...(patch.icon !== undefined ? { icon: patch.icon } : {}),
          ...(patch.sortOrder !== undefined ? { sortOrder: patch.sortOrder } : {}),
          ...(patch.active !== undefined ? { active: patch.active } : {}),
        })
        .where(eq(categories.id, id))
        .returning();
      return row ? mapCategory(row) : null;
    },

    async deleteCategory(id: string): Promise<boolean> {
      const rows = await executor.delete(categories).where(eq(categories.id, id)).returning();
      return rows.length > 0;
    },

    async countServicesByCategory(id: string): Promise<number> {
      const [row] = await executor
        .select({ n: sql<number>`count(*)::int` })
        .from(services)
        .where(eq(services.categoryId, id));
      return row?.n ?? 0;
    },

    async countProductsByCategory(id: string): Promise<number> {
      const [row] = await executor
        .select({ n: sql<number>`count(*)::int` })
        .from(products)
        .where(eq(products.categoryId, id));
      return row?.n ?? 0;
    },

    async countLiveListingsByCategory(id: string): Promise<number> {
      const [row] = await executor
        .select({ n: sql<number>`count(*)::int` })
        .from(liveListings)
        .where(eq(liveListings.categoryId, id));
      return row?.n ?? 0;
    },

    async countChildCategories(id: string): Promise<number> {
      const [row] = await executor
        .select({ n: sql<number>`count(*)::int` })
        .from(categories)
        .where(eq(categories.parentId, id));
      return row?.n ?? 0;
    },

    async listSiblingOrder(
      parentId: string | null,
      kind: "service" | "product",
    ): Promise<Array<{ id: string; sortOrder: number }>> {
      const parentClause =
        parentId === null ? sql`${categories.parentId} IS NULL` : eq(categories.parentId, parentId);
      const rows = await executor
        .select({ id: categories.id, sortOrder: categories.sortOrder })
        .from(categories)
        .where(and(eq(categories.kind, kind), parentClause))
        .orderBy(asc(categories.sortOrder), asc(categories.name));
      return rows;
    },

    // â”€â”€â”€ Locations â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    async insertLocation(data: {
      slug: string;
      name: string;
      kind: "city" | "area";
      parentId?: string | null;
      center: { lat: number; lng: number };
      sortOrder?: number;
    }): Promise<Location> {
      const id = newUlid();
      const rows = await executor
        .insert(locations)
        .values({
          id,
          slug: data.slug,
          name: data.name,
          kind: data.kind,
          parentId: data.parentId ?? null,
          center: sql`ST_GeomFromText(${pointWkt(data.center)}, 4326)`,
          sortOrder: data.sortOrder ?? 0,
        })
        .returning({ id: locations.id });
      if (rows.length === 0) throw new Error("Insert location returned no row");
      const inserted = await this.findLocationBySlug(data.slug);
      if (!inserted) throw new Error("Inserted location not found");
      return inserted;
    },

    async findLocationBySlug(slug: string): Promise<Location | null> {
      const rows = await executor
        .select(locationColumns())
        .from(locations)
        .where(eq(locations.slug, slug))
        .limit(1);
      return rows[0] ? await withParentSlug(executor, rows[0]) : null;
    },

    async findLocationByName(name: string): Promise<Location | null> {
      const rows = await executor
        .select(locationColumns())
        .from(locations)
        .where(eq(locations.name, name))
        .limit(1);
      return rows[0] ? await withParentSlug(executor, rows[0]) : null;
    },

    async listLocations(activeOnly: boolean): Promise<Location[]> {
      const rows = await executor
        .select(locationColumns())
        .from(locations)
        .where(activeOnly ? eq(locations.active, true) : sql`true`)
        .orderBy(asc(locations.sortOrder), asc(locations.name));
      const slugById = new Map(rows.map((row) => [row.id, row.slug]));
      return rows.map((row) =>
        mapLocation({
          ...row,
          parentSlug: row.parentId ? (slugById.get(row.parentId) ?? null) : null,
        }),
      );
    },

    async listAreas(citySlug: string): Promise<Location[]> {
      const city = await this.findLocationBySlug(citySlug);
      if (!city || city.kind !== "city") return [];
      const rows = await executor
        .select(locationColumns())
        .from(locations)
        .where(
          and(
            eq(locations.kind, "area"),
            eq(locations.parentId, city.id),
            eq(locations.active, true),
          ),
        )
        .orderBy(asc(locations.sortOrder), asc(locations.name));
      return rows.map((row) => mapLocation({ ...row, parentSlug: city.slug }));
    },

    async updateLocation(
      id: string,
      patch: {
        name?: string;
        slug?: string;
        active?: boolean;
        sortOrder?: number;
        center?: { lat: number; lng: number };
      },
    ): Promise<boolean> {
      const rows = await executor
        .update(locations)
        .set({
          ...(patch.name !== undefined ? { name: patch.name } : {}),
          ...(patch.slug !== undefined ? { slug: patch.slug } : {}),
          ...(patch.active !== undefined ? { active: patch.active } : {}),
          ...(patch.sortOrder !== undefined ? { sortOrder: patch.sortOrder } : {}),
          ...(patch.center !== undefined
            ? { center: sql`ST_GeomFromText(${pointWkt(patch.center)}, 4326)` }
            : {}),
        })
        .where(eq(locations.id, id))
        .returning({ id: locations.id });
      return rows.length > 0;
    },

    async deleteLocation(id: string): Promise<boolean> {
      const rows = await executor.delete(locations).where(eq(locations.id, id)).returning({ id: locations.id });
      return rows.length > 0;
    },

    async countChildLocations(parentId: string): Promise<number> {
      const [row] = await executor
        .select({ n: sql<number>`count(*)::int` })
        .from(locations)
        .where(eq(locations.parentId, parentId));
      return row?.n ?? 0;
    },

    // â”€â”€â”€ Services â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    async insertService(
      data: Omit<NewServiceRow, "id" | "priceMinor" | "images"> & {
        price: Money;
        images?: ServiceImages;
      },
    ): Promise<Service> {
      const id = newUlid();
      const [row] = await executor
        .insert(services)
        .values({
          ...data,
          id,
          priceMinor: data.price.amountMinor,
          images: data.images ?? null,
        })
        .returning();
      if (!row) throw new Error("Insert service returned no row");
      return mapService(row);
    },

    async findServiceBySlug(slug: string): Promise<Service | null> {
      const [row] = await executor.select().from(services).where(eq(services.slug, slug)).limit(1);
      return row ? mapService(row) : null;
    },

    async findServicesByVendorId(vendorId: VendorId): Promise<Service[]> {
      const rows = await executor.select().from(services).where(eq(services.vendorId, vendorId));
      return rows.map(mapService);
    },

    // â”€â”€â”€ Products â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    async insertProduct(
      data: Omit<NewProductRow, "id" | "priceMinor" | "bulkOptions" | "images"> & {
        price: Money;
        bulkOptions?: ProductBulkOptions;
        images?: ProductImages;
      },
    ): Promise<Product> {
      const id = newUlid();
      const [row] = await executor
        .insert(products)
        .values({
          ...data,
          id,
          priceMinor: data.price.amountMinor,
          bulkOptions: data.bulkOptions ?? null,
          images: data.images ?? null,
        })
        .returning();
      if (!row) throw new Error("Insert product returned no row");
      return mapProduct(row);
    },

    async findProductBySlug(slug: string): Promise<Product | null> {
      const [row] = await executor.select().from(products).where(eq(products.slug, slug)).limit(1);
      return row ? mapProduct(row) : null;
    },

    async findProductsBySellerId(sellerId: UserId): Promise<Product[]> {
      const rows = await executor.select().from(products).where(eq(products.sellerId, sellerId));
      return rows.map(mapProduct);
    },

    async getVendorServiceListingStats(vendorId: VendorId): Promise<{
      activeCount: number;
      draftCount: number;
      minPriceMinor: number | null;
      maxPriceMinor: number | null;
      avgPriceMinor: number | null;
    }> {
      const [stats] = await executor
        .select({
          activeCount: sql<number>`COUNT(*) FILTER (WHERE ${services.listingStatus} = 'active')::int`,
          draftCount: sql<number>`COUNT(*) FILTER (WHERE ${services.listingStatus} = 'draft')::int`,
          minPrice: sql<number | null>`MIN(${services.priceMinor})`,
          maxPrice: sql<number | null>`MAX(${services.priceMinor})`,
          avgPrice: sql<number | null>`ROUND(AVG(${services.priceMinor}))::int`,
        })
        .from(services)
        .where(eq(services.vendorId, vendorId));

      return {
        activeCount: Number(stats?.activeCount ?? 0),
        draftCount: Number(stats?.draftCount ?? 0),
        minPriceMinor:
          stats?.minPrice !== null && stats?.minPrice !== undefined ? Number(stats.minPrice) : null,
        maxPriceMinor:
          stats?.maxPrice !== null && stats?.maxPrice !== undefined ? Number(stats.maxPrice) : null,
        avgPriceMinor:
          stats?.avgPrice !== null && stats?.avgPrice !== undefined ? Number(stats.avgPrice) : null,
      };
    },
  };
}

/** Select shape that flattens the PostGIS center into plain values. */
function locationColumns() {
  return {
    id: locations.id,
    slug: locations.slug,
    name: locations.name,
    kind: locations.kind,
    parentId: locations.parentId,
    lat: sql<number>`ST_Y(${locations.center})`,
    lng: sql<number>`ST_X(${locations.center})`,
    active: locations.active,
    sortOrder: locations.sortOrder,
  };
}

/** Resolve a single row's parent slug (locations is a small table â€” JS join). */
async function withParentSlug(executor: DbExecutor, row: LocationSelect): Promise<Location> {
  let parentSlug: string | null = null;
  if (row.parentId) {
    const [parent] = await executor
      .select({ slug: locations.slug })
      .from(locations)
      .where(eq(locations.id, row.parentId))
      .limit(1);
    parentSlug = parent?.slug ?? null;
  }
  return mapLocation({ ...row, parentSlug });
}

export type CatalogRepository = ReturnType<typeof createCatalogRepository>;

