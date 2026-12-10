import "server-only";
import { asc, eq, inArray, sql } from "drizzle-orm";
import type { DbExecutor } from "@servyn/db";
import { vendorProfiles, services, type VendorProfileRow, type ServiceRow } from "@servyn/db";
import {
  asVendorId,
  asUserId,
  asServiceId,
  newUlid,
  money,
  type VendorId,
  type UserId,
  type ServiceId,
  type Money,
} from "@servyn/core";
import { pointWkt } from "./repository";
import {
  VendorGallerySchema,
  VendorSocialLinksSchema,
  ServiceImagesSchema,
  ServiceAddOnsSchema,
  BookingModelSchema,
  type VendorGallery,
  type VendorSocialLinks,
  type ServiceImages,
  type ServiceAddOns,
} from "./schema";

// ─── Domain types ─────────────────────────────────────────────────────────────

export interface VendorProfile {
  id: VendorId;
  userId: UserId;
  businessName: string;
  slug: string;
  description: string | null;
  galleryImages: VendorGallery;
  socialLinks: VendorSocialLinks;
  policiesText: string | null;
  bookingModel: "request" | "instant" | "quote";
  categoryId: string | null;
  serviceAreaCenter: { lat: number; lng: number } | null;
  stripeAccountId: string | null;
  connectChargesEnabled: boolean;
  connectPayoutsEnabled: boolean;
  connectDetailsSubmitted: boolean;
  isSeller: boolean;
  verificationStatus: "unverified" | "pending" | "verified" | "rejected";
  /** Display value: ratingAvg raw stored integer divided by 100. e.g. 450 → 4.50 */
  ratingAvg: number;
  ratingCount: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface VendorService {
  id: ServiceId;
  vendorId: VendorId;
  categoryId: string;
  slug: string;
  title: string;
  description: string | null;
  durationMinutes: number;
  price: Money;
  images: ServiceImages;
  addOns: ServiceAddOns;
  depositMinor: number | null;
  serviceArea: string | null;
  bookingModel: "request" | "instant" | "quote";
  listingStatus: "draft" | "active" | "paused" | "deleted";
  leadTimeMinutes: number;
  bufferMinutes: number;
  createdAt: Date;
  updatedAt: Date;
}

// ─── Mappers ──────────────────────────────────────────────────────────────────

type VendorProfileSelectRow = Omit<VendorProfileRow, "serviceArea"> & {
  lat: number | null;
  lng: number | null;
};

function vendorProfileColumns() {
  return {
    id: vendorProfiles.id,
    userId: vendorProfiles.userId,
    businessName: vendorProfiles.businessName,
    slug: vendorProfiles.slug,
    description: vendorProfiles.description,
    lat: sql<number | null>`ST_Y(${vendorProfiles.serviceArea})`,
    lng: sql<number | null>`ST_X(${vendorProfiles.serviceArea})`,
    stripeAccountId: vendorProfiles.stripeAccountId,
    connectChargesEnabled: vendorProfiles.connectChargesEnabled,
    connectPayoutsEnabled: vendorProfiles.connectPayoutsEnabled,
    connectDetailsSubmitted: vendorProfiles.connectDetailsSubmitted,
    isSeller: vendorProfiles.isSeller,
    verificationStatus: vendorProfiles.verificationStatus,
    ratingAvg: vendorProfiles.ratingAvg,
    ratingCount: vendorProfiles.ratingCount,
    galleryImages: vendorProfiles.galleryImages,
    socialLinks: vendorProfiles.socialLinks,
    policiesText: vendorProfiles.policiesText,
    bookingModel: vendorProfiles.bookingModel,
    categoryId: vendorProfiles.categoryId,
    createdAt: vendorProfiles.createdAt,
    updatedAt: vendorProfiles.updatedAt,
  };
}

export function mapVendorProfile(row: VendorProfileSelectRow): VendorProfile {
  const galleryImages =
    row.galleryImages != null ? VendorGallerySchema.parse(row.galleryImages) : null;
  const socialLinks =
    row.socialLinks != null ? VendorSocialLinksSchema.parse(row.socialLinks) : null;
  const serviceAreaCenter =
    row.lat !== null && row.lng !== null && Number.isFinite(row.lat) && Number.isFinite(row.lng)
      ? { lat: row.lat, lng: row.lng }
      : null;
  return {
    id: asVendorId(row.id),
    userId: asUserId(row.userId),
    businessName: row.businessName,
    slug: row.slug,
    description: row.description ?? null,
    galleryImages,
    socialLinks,
    policiesText: row.policiesText ?? null,
    bookingModel: BookingModelSchema.parse(row.bookingModel ?? "request"),
    categoryId: row.categoryId ?? null,
    serviceAreaCenter,
    stripeAccountId: row.stripeAccountId ?? null,
    connectChargesEnabled: row.connectChargesEnabled ?? false,
    connectPayoutsEnabled: row.connectPayoutsEnabled ?? false,
    connectDetailsSubmitted: row.connectDetailsSubmitted ?? false,
    isSeller: row.isSeller,
    verificationStatus: row.verificationStatus,
    ratingAvg: row.ratingAvg / 100,
    ratingCount: row.ratingCount,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function mapVendorService(row: ServiceRow): VendorService {
  const images = row.images != null ? ServiceImagesSchema.parse(row.images) : [];
  const addOns = row.addOns != null ? ServiceAddOnsSchema.parse(row.addOns) : null;
  return {
    id: asServiceId(row.id),
    vendorId: asVendorId(row.vendorId),
    categoryId: row.categoryId,
    slug: row.slug,
    title: row.title,
    description: row.description ?? null,
    durationMinutes: row.durationMinutes,
    price: money(row.priceMinor),
    images,
    addOns,
    depositMinor: row.depositMinor ?? null,
    serviceArea: row.serviceArea ?? null,
    bookingModel: row.bookingModel,
    listingStatus: row.listingStatus,
    leadTimeMinutes: row.leadTimeMinutes,
    bufferMinutes: row.bufferMinutes,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

// ─── Repository factory ───────────────────────────────────────────────────────

export function createVendorRepository(executor: DbExecutor) {
  return {
    // ─── Vendor profiles ───────────────────────────────────────────────────

    async findVendorProfileBySlug(slug: string): Promise<VendorProfile | null> {
      const [row] = await executor
        .select(vendorProfileColumns())
        .from(vendorProfiles)
        .where(eq(vendorProfiles.slug, slug))
        .limit(1);
      return row ? mapVendorProfile(row) : null;
    },

    async findVendorProfileByUserId(userId: string): Promise<VendorProfile | null> {
      const [row] = await executor
        .select(vendorProfileColumns())
        .from(vendorProfiles)
        .where(eq(vendorProfiles.userId, userId))
        .limit(1);
      return row ? mapVendorProfile(row) : null;
    },

    async findVendorProfileById(id: string): Promise<VendorProfile | null> {
      const [row] = await executor
        .select(vendorProfileColumns())
        .from(vendorProfiles)
        .where(eq(vendorProfiles.id, id))
        .limit(1);
      return row ? mapVendorProfile(row) : null;
    },

    async listAllVendorSlugs(): Promise<string[]> {
      const rows = await executor.select({ slug: vendorProfiles.slug }).from(vendorProfiles);
      return rows.map((r) => r.slug);
    },

    /**
     * Batch-loads all vendors that have at least one active service in 2 queries
     * (eliminates N+1 per-vendor queries on /services).
     */
    async listVendorsWithActiveServices(): Promise<
      Array<{ vendor: VendorProfile; services: VendorService[] }>
    > {
      const activeServiceRows = await executor
        .select()
        .from(services)
        .where(eq(services.listingStatus, "active"))
        .orderBy(asc(services.createdAt));

      if (activeServiceRows.length === 0) return [];

      const byVendorId = new Map<string, VendorService[]>();
      for (const row of activeServiceRows) {
        const mapped = mapVendorService(row);
        const list = byVendorId.get(row.vendorId);
        if (list) {
          list.push(mapped);
        } else {
          byVendorId.set(row.vendorId, [mapped]);
        }
      }

      const vendorIds = Array.from(byVendorId.keys());
      const vendorRows = await executor
        .select(vendorProfileColumns())
        .from(vendorProfiles)
        .where(inArray(vendorProfiles.id, vendorIds));

      return vendorRows.map((row) => ({
        vendor: mapVendorProfile(row),
        services: byVendorId.get(row.id) ?? [],
      }));
    },

    async updateVendorProfile(
      id: string,
      patch: Partial<
        Pick<
          VendorProfile,
          | "businessName"
          | "description"
          | "galleryImages"
          | "socialLinks"
          | "policiesText"
          | "bookingModel"
          | "categoryId"
        >
      > & { serviceAreaCenter?: { lat: number; lng: number } | null },
    ): Promise<VendorProfile | null> {
      const set: Record<string, unknown> = {};
      if (patch.businessName !== undefined) set["businessName"] = patch.businessName;
      if (patch.description !== undefined) set["description"] = patch.description;
      if (patch.galleryImages !== undefined) set["galleryImages"] = patch.galleryImages;
      if (patch.socialLinks !== undefined) set["socialLinks"] = patch.socialLinks;
      if (patch.policiesText !== undefined) set["policiesText"] = patch.policiesText;
      if (patch.bookingModel !== undefined) set["bookingModel"] = patch.bookingModel;
      if (patch.categoryId !== undefined) set["categoryId"] = patch.categoryId;
      if (patch.serviceAreaCenter !== undefined) {
        set["serviceArea"] =
          patch.serviceAreaCenter !== null
            ? sql`ST_GeomFromText(${pointWkt(patch.serviceAreaCenter)}, 4326)`
            : null;
      }
      set["updatedAt"] = new Date();

      const rows = await executor
        .update(vendorProfiles)
        .set(set)
        .where(eq(vendorProfiles.id, id))
        .returning({ id: vendorProfiles.id });
      if (rows.length === 0) return null;
      return this.findVendorProfileById(id);
    },

    // ─── Vendor services ───────────────────────────────────────────────────

    async findServicesByVendorId(vendorId: string): Promise<VendorService[]> {
      const rows = await executor
        .select()
        .from(services)
        .where(eq(services.vendorId, vendorId))
        .orderBy(asc(services.createdAt));
      return rows.map(mapVendorService);
    },

    async findActiveServicesByVendorId(vendorId: string): Promise<VendorService[]> {
      const rows = await executor
        .select()
        .from(services)
        .where(sql`${services.vendorId} = ${vendorId} AND ${services.listingStatus} = 'active'`)
        .orderBy(asc(services.createdAt));
      return rows.map(mapVendorService);
    },

    async findServiceById(id: string): Promise<VendorService | null> {
      const [row] = await executor.select().from(services).where(eq(services.id, id)).limit(1);
      return row ? mapVendorService(row) : null;
    },

    async insertService(data: {
      vendorId: string;
      categoryId: string;
      title: string;
      description?: string | null;
      durationMinutes: number;
      price: Money;
      bookingModel: "request" | "instant" | "quote";
      addOns?: ServiceAddOns;
      depositMinor?: number | null;
      images?: ServiceImages;
    }): Promise<VendorService> {
      const id = newUlid();
      const slug = slugifyService(data.title) + "-" + id.slice(-6).toLowerCase();
      const [row] = await executor
        .insert(services)
        .values({
          id,
          vendorId: data.vendorId,
          categoryId: data.categoryId,
          slug,
          title: data.title,
          description: data.description ?? null,
          durationMinutes: data.durationMinutes,
          priceMinor: data.price.amountMinor,
          bookingModel: data.bookingModel,
          listingStatus: "draft",
          addOns: data.addOns ?? null,
          depositMinor: data.depositMinor ?? null,
          images: data.images ?? null,
        })
        .returning();
      if (!row) throw new Error("Insert service returned no row");
      return mapVendorService(row);
    },

    async updateService(
      id: string,
      patch: Partial<{
        title: string;
        description: string | null;
        durationMinutes: number;
        price: Money;
        bookingModel: "request" | "instant" | "quote";
        addOns: ServiceAddOns;
        depositMinor: number | null;
        leadTimeMinutes: number;
        bufferMinutes: number;
        images: ServiceImages;
        categoryId: string;
        listingStatus: "draft" | "active" | "paused" | "deleted";
      }>,
    ): Promise<VendorService | null> {
      const set: Record<string, unknown> = {};
      if (patch.title !== undefined) set["title"] = patch.title;
      if (patch.description !== undefined) set["description"] = patch.description;
      if (patch.durationMinutes !== undefined) set["durationMinutes"] = patch.durationMinutes;
      if (patch.price !== undefined) set["priceMinor"] = patch.price.amountMinor;
      if (patch.bookingModel !== undefined) set["bookingModel"] = patch.bookingModel;
      if (patch.addOns !== undefined) set["addOns"] = patch.addOns;
      if (patch.depositMinor !== undefined) set["depositMinor"] = patch.depositMinor;
      if (patch.leadTimeMinutes !== undefined) set["leadTimeMinutes"] = patch.leadTimeMinutes;
      if (patch.bufferMinutes !== undefined) set["bufferMinutes"] = patch.bufferMinutes;
      if (patch.images !== undefined) set["images"] = patch.images;
      if (patch.categoryId !== undefined) set["categoryId"] = patch.categoryId;
      if (patch.listingStatus !== undefined) set["listingStatus"] = patch.listingStatus;
      set["updatedAt"] = new Date();

      const [row] = await executor.update(services).set(set).where(eq(services.id, id)).returning();
      return row ? mapVendorService(row) : null;
    },

    async setServiceStatus(
      id: string,
      status: "draft" | "active" | "paused" | "deleted",
    ): Promise<VendorService | null> {
      const [row] = await executor
        .update(services)
        .set({ listingStatus: status, updatedAt: new Date() })
        .where(eq(services.id, id))
        .returning();
      return row ? mapVendorService(row) : null;
    },

    // ─── Stripe Connect ────────────────────────────────────────────────────

    async updateVendorStripeAccountId(
      id: string,
      stripeAccountId: string,
    ): Promise<void> {
      await executor
        .update(vendorProfiles)
        .set({ stripeAccountId, updatedAt: new Date() })
        .where(eq(vendorProfiles.id, id));
    },

    async findVendorByStripeAccountId(stripeAccountId: string): Promise<VendorProfile | null> {
      const [row] = await executor
        .select(vendorProfileColumns())
        .from(vendorProfiles)
        .where(eq(vendorProfiles.stripeAccountId, stripeAccountId))
        .limit(1);
      return row ? mapVendorProfile(row) : null;
    },

    async updateVendorConnectStatus(
      id: string,
      status: {
        connectChargesEnabled: boolean;
        connectPayoutsEnabled: boolean;
        connectDetailsSubmitted: boolean;
      },
    ): Promise<void> {
      await executor
        .update(vendorProfiles)
        .set({
          connectChargesEnabled: status.connectChargesEnabled,
          connectPayoutsEnabled: status.connectPayoutsEnabled,
          connectDetailsSubmitted: status.connectDetailsSubmitted,
          updatedAt: new Date(),
        })
        .where(eq(vendorProfiles.id, id));
    },
  };
}

export type VendorRepository = ReturnType<typeof createVendorRepository>;

// ─── Helpers ──────────────────────────────────────────────────────────────────

function slugifyService(title: string): string {
  return (
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 44) || "service"
  );
}
