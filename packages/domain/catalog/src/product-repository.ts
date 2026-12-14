import "server-only";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import type { DbExecutor } from "@servyn/db";
import { products, type ProductRow, type NewProductRow } from "@servyn/db";
import {
  asCategoryId,
  asProductId,
  asUserId,
  newUlid,
  money,
  type CategoryId,
  type ProductId,
  type UserId,
  type Money,
} from "@servyn/core";
import {
  ProductBulkOptionsSchema,
  type CreateProductInput,
  type UpdateProductInput,
  type ProductDto,
  type ProductImages,
  type ProductBulkOptions,
} from "@servyn/shared";

// â”€â”€â”€ Internal domain type â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

export interface ProductRecord {
  id: ProductId;
  sellerId: UserId;
  categoryId: CategoryId;
  slug: string;
  title: string;
  description: string | null;
  price: Money;
  stock: number;
  /** Parsed bulk options array (empty if none set). */
  bulkOptions: ProductBulkOptions;
  /** Raw images jsonb â€” stored as {url, alt} pairs or legacy {key, alt} pairs. */
  images: ProductImages;
  listingStatus: "draft" | "active" | "paused" | "deleted" | "flagged" | "edit_requested";
  createdAt: Date;
  updatedAt: Date;
}

// â”€â”€â”€ Internal image schema â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// Products in U23 store images as [{url, alt?}] in the jsonb column.
// (R2-keyed images are deferred to U24.)

import { z } from "zod/v4";

const StoredImageSchema = z.object({
  url: z.string(),
  alt: z.string().optional(),
});
const StoredImagesSchema = z.array(StoredImageSchema);

// â”€â”€â”€ Mapper â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

function mapProductRow(row: ProductRow): ProductRecord {
  const bulkOptions =
    row.bulkOptions !== null && row.bulkOptions !== undefined
      ? ProductBulkOptionsSchema.parse(row.bulkOptions)
      : [];

  const rawImages = row.images;
  let images: ProductImages = [];
  if (rawImages !== null && rawImages !== undefined) {
    const parsed = StoredImagesSchema.safeParse(rawImages);
    if (parsed.success) {
      images = parsed.data.map((img) => ({ url: img.url, alt: img.alt }));
    }
  }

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

export function productRecordToDto(record: ProductRecord): ProductDto {
  return {
    id: record.id,
    sellerId: record.sellerId,
    categoryId: record.categoryId,
    slug: record.slug,
    title: record.title,
    description: record.description,
    priceMinor: record.price.amountMinor,
    stock: record.stock,
    bulkOptions: record.bulkOptions.length > 0 ? record.bulkOptions : null,
    images: record.images,
    listingStatus: record.listingStatus,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

// â”€â”€â”€ Slug generation â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

function toSlug(title: string, suffix: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return `${base}-${suffix}`;
}

// â”€â”€â”€ Repository factory â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

export function createProductRepository(executor: DbExecutor) {
  return {
    async insertProduct(
      input: CreateProductInput & { sellerId: string },
    ): Promise<ProductRecord> {
      const id = newUlid();
      const slug = toSlug(input.title, id.slice(-6).toLowerCase());

      const data: NewProductRow = {
        id,
        sellerId: input.sellerId,
        categoryId: input.categoryId,
        slug,
        title: input.title,
        description: input.description ?? null,
        priceMinor: input.priceMinor,
        stock: input.stock,
        bulkOptions: input.bulkOptions ?? null,
        images: input.images ?? null,
        listingStatus: "draft",
      };

      const [row] = await executor.insert(products).values(data).returning();
      if (!row) throw new Error("Insert product returned no row");
      return mapProductRow(row);
    },

    async findProductById(id: string): Promise<ProductRecord | null> {
      const [row] = await executor.select().from(products).where(eq(products.id, id)).limit(1);
      return row ? mapProductRow(row) : null;
    },

    async findProductBySlug(slug: string): Promise<ProductRecord | null> {
      const [row] = await executor
        .select()
        .from(products)
        .where(eq(products.slug, slug))
        .limit(1);
      return row ? mapProductRow(row) : null;
    },

    async listProductsBySellerId(sellerId: string): Promise<ProductRecord[]> {
      const rows = await executor
        .select()
        .from(products)
        .where(
          and(eq(products.sellerId, sellerId), sql`${products.listingStatus} != 'deleted'`),
        )
        .orderBy(asc(products.createdAt));
      return rows.map(mapProductRow);
    },

    async listActiveProducts(opts: {
      categoryId?: string;
      q?: string;
      limit: number;
      offset: number;
    }): Promise<{ products: ProductRecord[]; total: number }> {
      const { categoryId, q, limit, offset } = opts;

      const conditions = [sql`${products.listingStatus} = 'active'`];
      if (categoryId) conditions.push(eq(products.categoryId, categoryId));
      if (q && q.trim().length > 0) {
        const tsQuery = q
          .trim()
          .split(/\s+/)
          .map((w) => w.replace(/[^a-zA-Z0-9]/g, ""))
          .filter(Boolean)
          .join(" & ");
        if (tsQuery) {
          conditions.push(sql`search_vector @@ to_tsquery('english', ${tsQuery})`);
        }
      }

      const whereClause = and(...conditions);

      const [countRow] = await executor
        .select({ n: sql<number>`count(*)::int` })
        .from(products)
        .where(whereClause);

      const rows = await executor
        .select()
        .from(products)
        .where(whereClause)
        .orderBy(desc(products.createdAt))
        .limit(limit)
        .offset(offset);

      return {
        products: rows.map(mapProductRow),
        total: countRow?.n ?? 0,
      };
    },

    async updateProduct(
      id: string,
      patch: UpdateProductInput,
    ): Promise<ProductRecord | null> {
      const setPatch: Partial<ProductRow> = {};
      if (patch.categoryId !== undefined) setPatch.categoryId = patch.categoryId;
      if (patch.title !== undefined) setPatch.title = patch.title;
      if (patch.description !== undefined) setPatch.description = patch.description;
      if (patch.priceMinor !== undefined) setPatch.priceMinor = patch.priceMinor;
      if (patch.stock !== undefined) setPatch.stock = patch.stock;
      if (patch.bulkOptions !== undefined)
        setPatch.bulkOptions = patch.bulkOptions ?? null;
      if (patch.images !== undefined)
        setPatch.images = patch.images ?? null;
      setPatch.updatedAt = new Date();

      const [row] = await executor
        .update(products)
        .set(setPatch)
        .where(eq(products.id, id))
        .returning();
      return row ? mapProductRow(row) : null;
    },

    async setProductStatus(
      id: string,
      status: "draft" | "active" | "paused" | "deleted" | "flagged" | "edit_requested",
    ): Promise<ProductRecord | null> {
      const [row] = await executor
        .update(products)
        .set({ listingStatus: status, updatedAt: new Date() })
        .where(eq(products.id, id))
        .returning();
      return row ? mapProductRow(row) : null;
    },

    /**
     * Atomically decrement product stock if sufficient stock remains.
     * Returns true if decremented, false if insufficient stock or missing.
     */
    async decrementStock(id: string, qty: number): Promise<boolean> {
      if (qty <= 0) return false;
      const rows = await executor
        .update(products)
        .set({
          stock: sql`${products.stock} - ${qty}`,
          updatedAt: new Date(),
        })
        .where(and(eq(products.id, id), sql`${products.stock} >= ${qty}`))
        .returning({ id: products.id });
      return rows.length > 0;
    },

    async getSellerProductListingStats(sellerId: UserId): Promise<{
      activeCount: number;
      draftCount: number;
      minPriceMinor: number | null;
      maxPriceMinor: number | null;
      avgPriceMinor: number | null;
    }> {
      const [stats] = await executor
        .select({
          activeCount: sql<number>`COUNT(*) FILTER (WHERE ${products.listingStatus} = 'active')::int`,
          draftCount: sql<number>`COUNT(*) FILTER (WHERE ${products.listingStatus} = 'draft')::int`,
          minPrice: sql<number | null>`MIN(${products.priceMinor})`,
          maxPrice: sql<number | null>`MAX(${products.priceMinor})`,
          avgPrice: sql<number | null>`ROUND(AVG(${products.priceMinor}))::int`,
        })
        .from(products)
        .where(eq(products.sellerId, sellerId));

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

export type ProductRepository = ReturnType<typeof createProductRepository>;
// â”€â”€â”€ U24: seller-scoped active-product helpers (module-level so the vendor
// repository can reuse them without instantiating a second factory) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

export async function findActiveProductsBySeller(
  executor: DbExecutor,
  sellerId: string,
): Promise<ProductRecord[]> {
  const rows = await executor
    .select()
    .from(products)
    .where(
      and(
        eq(products.sellerId, sellerId),
        sql`${products.listingStatus} = 'active'`,
      ),
    )
    .orderBy(desc(products.createdAt))
    .limit(200);
  return rows.map(mapProductRow);
}

export async function listActiveProductSellerIds(
  executor: DbExecutor,
): Promise<string[]> {
  const rows = await executor
    .selectDistinct({ sellerId: products.sellerId })
    .from(products)
    .where(sql`${products.listingStatus} = 'active'`);
  return rows.map((r) => r.sellerId);
}

export async function listActiveProductRefs(
  executor: DbExecutor,
): Promise<Array<{ slug: string; categoryId: string | null; sellerId: string }>> {
  const rows = await executor
    .select({
      slug: products.slug,
      categoryId: products.categoryId,
      sellerId: products.sellerId,
    })
    .from(products)
    .where(sql`${products.listingStatus} = 'active'`)
    .orderBy(desc(products.createdAt))
    .limit(5000);
  return rows.map((r) => ({
    slug: r.slug,
    categoryId: r.categoryId ?? null,
    sellerId: r.sellerId,
  }));
}

export async function countActiveProductsBySeller(
  executor: DbExecutor,
  sellerId: string,
): Promise<number> {
  const [row] = await executor
    .select({ n: sql<number>`count(*)::int` })
    .from(products)
    .where(
      and(
        eq(products.sellerId, sellerId),
        sql`${products.listingStatus} = 'active'`,
      ),
    );
  return row?.n ?? 0;
}

export async function listActiveProductSlugsBySellerIds(
  executor: DbExecutor,
  sellerIds: ReadonlyArray<string>,
): Promise<Map<string, string[]>> {
  const result = new Map<string, string[]>();
  if (sellerIds.length === 0) return result;
  const rows = await executor
    .select({ sellerId: products.sellerId, slug: products.slug })
    .from(products)
    .where(
      and(
        inArray(products.sellerId, [...sellerIds]),
        sql`${products.listingStatus} = 'active'`,
      ),
    );
  for (const row of rows) {
    const list = result.get(row.sellerId);
    if (list) list.push(row.slug);
    else result.set(row.sellerId, [row.slug]);
  }
  return result;
}

