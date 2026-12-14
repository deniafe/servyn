"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "@servyn/db";
import {
  createVendorRepository,
  createCatalogRepository,
  type VendorProfile,
  type VendorService,
} from "@servyn/domain-catalog";
import {
  createIdentityRepository,
  canPublishListing,
  canPublishEnhancedListing,
} from "@servyn/domain-identity";
import { isKillSwitchOpen } from "@servyn/observability";
import { money } from "@servyn/core";
import { createLogger } from "@servyn/observability";
import { inngest } from "@/inngest/client";
import { requireRole } from "@/lib/auth";
import { emitAvailabilityChanged, upcomingDates } from "@/lib/availability-dates";

const logger = createLogger({ service: "web", module: "vendor.actions" });

export type VendorActionResult<T> =
  | { readonly ok: true; readonly data: T }
  | { readonly ok: false; readonly error: { readonly code: string; readonly message: string } };

function revalidateVendorPaths(vendorSlug: string) {
  revalidatePath("/vendor/services");
  revalidatePath("/vendor/profile");
  revalidatePath("/services");
  revalidatePath(`/services/${vendorSlug}`);
}

// ─── Input schemas ────────────────────────────────────────────────────────────

const ServiceAddOnInputSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1).max(60),
  description: z.string().trim().max(200).optional(),
  priceMinor: z.number().int().min(0).max(5_000_000),
  optional: z.boolean().default(true),
});

const UpdateVendorProfileSchema = z.object({
  businessName: z.string().trim().min(2).max(80).optional(),
  description: z.string().trim().max(1000).nullable().optional(),
  policiesText: z.string().trim().max(2000).nullable().optional(),
  bookingModel: z.enum(["request", "instant", "quote"]).optional(),
  categoryId: z.string().nullable().optional(),
  locationSlug: z.string().trim().min(1).nullable().optional(),
  galleryImages: z.array(z.string().max(500_000)).max(4).nullable().optional(),
  socialLinks: z
    .object({
      instagram: z.string().url().optional(),
      twitter: z.string().url().optional(),
      tiktok: z.string().url().optional(),
      website: z.string().url().optional(),
    })
    .nullable()
    .optional(),
});

const CreateServiceSchema = z.object({
  title: z.string().trim().min(2).max(120),
  description: z.string().trim().min(4).max(2000).optional(),
  durationMinutes: z.number().int().min(15).max(480),
  priceMinor: z.number().int().min(100).max(5_000_000),
  bookingModel: z.enum(["request", "instant", "quote"]).default("request"),
  categoryId: z.string().min(1),
  addOns: z.array(ServiceAddOnInputSchema).max(10).nullable().optional(),
  depositMinor: z.number().int().min(0).max(5_000_000).nullable().optional(),
  publish: z.boolean().optional(),
});

const UpdateServiceSchema = z.object({
  title: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().min(4).max(2000).nullable().optional(),
  durationMinutes: z.number().int().min(15).max(480).optional(),
  priceMinor: z.number().int().min(100).max(5_000_000).optional(),
  bookingModel: z.enum(["request", "instant", "quote"]).optional(),
  categoryId: z.string().min(1).optional(),
  addOns: z.array(ServiceAddOnInputSchema).max(10).nullable().optional(),
  depositMinor: z.number().int().min(0).max(5_000_000).nullable().optional(),
  leadTimeMinutes: z.number().int().min(0).max(10_080).optional(),
  bufferMinutes: z.number().int().min(0).max(240).optional(),
});

const ServiceIdSchema = z.string().trim().min(1);
const SetServiceStatusSchema = z.object({
  id: ServiceIdSchema,
  status: z.enum(["draft", "active", "paused", "deleted"]),
});

// ─── Action: update vendor profile ───────────────────────────────────────────

export async function updateVendorProfileAction(
  input: z.input<typeof UpdateVendorProfileSchema>,
): Promise<VendorActionResult<VendorProfile>> {
  const gate = await requireRole("vendor", {});
  if (!gate.allowed) {
    return { ok: false, error: { code: "FORBIDDEN", message: "Vendor role required." } };
  }

  const parsed = UpdateVendorProfileSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: {
        code: "VALIDATION_ERROR",
        message: parsed.error.issues[0]?.message ?? "Invalid profile data.",
      },
    };
  }

  const vendor = gate.session.identity.vendorProfile;
  if (!vendor) {
    return { ok: false, error: { code: "NOT_FOUND", message: "Vendor profile not found." } };
  }

  const data = parsed.data;
  const db = getDb();
  const catalogRepo = createCatalogRepository(db);

  if (data.categoryId) {
    const cat = await catalogRepo.findCategoryById(data.categoryId);
    if (!cat || cat.kind !== "service") {
      return {
        ok: false,
        error: { code: "NOT_FOUND", message: "Category not found or not a service category." },
      };
    }
  }

  let serviceAreaCenter: { lat: number; lng: number } | null | undefined;
  if (data.locationSlug !== undefined) {
    if (data.locationSlug === null) {
      serviceAreaCenter = null;
    } else {
      const loc = await catalogRepo.findLocationBySlug(data.locationSlug);
      if (!loc) {
        return {
          ok: false,
          error: { code: "NOT_FOUND", message: "Selected service area was not found." },
        };
      }
      serviceAreaCenter = loc.center;
    }
  }

  try {
    const vendorRepo = createVendorRepository(db);
    const updated = await vendorRepo.updateVendorProfile(vendor.id as string, {
      businessName: data.businessName,
      description: data.description,
      policiesText: data.policiesText,
      bookingModel: data.bookingModel,
      categoryId: data.categoryId,
      galleryImages: data.galleryImages,
      socialLinks: data.socialLinks,
      serviceAreaCenter,
    });

    if (!updated) {
      return {
        ok: false,
        error: { code: "NOT_FOUND", message: "Vendor profile not found after update." },
      };
    }

    logger.info("vendor profile updated", { vendorId: vendor.id });
    revalidateVendorPaths(updated.slug);
    return { ok: true, data: updated };
  } catch (error) {
    logger.error("vendor profile update failed", {
      vendorId: vendor.id,
      error: error instanceof Error ? error.message : "unknown",
    });
    return {
      ok: false,
      error: { code: "INTERNAL_ERROR", message: "Could not update vendor profile." },
    };
  }
}

// ─── Action: create service ───────────────────────────────────────────────────

type PublishEligibilityResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly error: { readonly code: string; readonly message: string } };

async function checkPublishEligibility(
  db: ReturnType<typeof getDb>,
  userId: Parameters<ReturnType<typeof createIdentityRepository>["findVendorProfileByUserId"]>[0],
  categoryId: string | null | undefined,
): Promise<PublishEligibilityResult> {
  const identityRepo = createIdentityRepository(db);
  const vendorProfile = await identityRepo.findVendorProfileByUserId(userId);
  if (!vendorProfile || !canPublishListing(vendorProfile)) {
    return {
      ok: false,
      error: {
        code: "VERIFICATION_REQUIRED",
        message:
          "Your identity and business documents must be verified before you can publish a service. Go to Verification in your dashboard to upload your documents.",
      },
    };
  }

  const catalogRepo = createCatalogRepository(db);
  const category = categoryId ? await catalogRepo.findCategoryById(categoryId) : null;
  if (category?.trustTier === "enhanced") {
    if (!isKillSwitchOpen("childcare.enhanced")) {
      return {
        ok: false,
        error: {
          code: "FORBIDDEN",
          message: "Childcare enhanced verification is not yet active on this platform.",
        },
      };
    }
    const verificationList = await identityRepo.findVerificationsByVendorId(vendorProfile.id);
    if (!canPublishEnhancedListing(vendorProfile, verificationList)) {
      return {
        ok: false,
        error: {
          code: "ENHANCED_VERIFICATION_REQUIRED",
          message:
            "Complete childcare verification (DBS, qualifications, references, and safeguarding policy acceptance) before publishing this service.",
        },
      };
    }
  }

  return { ok: true };
}

export async function createServiceAction(
  input: z.input<typeof CreateServiceSchema>,
): Promise<VendorActionResult<VendorService>> {
  const gate = await requireRole("vendor", {});
  if (!gate.allowed) {
    return { ok: false, error: { code: "FORBIDDEN", message: "Vendor role required." } };
  }

  const parsed = CreateServiceSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: {
        code: "VALIDATION_ERROR",
        message: parsed.error.issues[0]?.message ?? "Invalid service data.",
      },
    };
  }

  const vendor = gate.session.identity.vendorProfile;
  if (!vendor) {
    return { ok: false, error: { code: "NOT_FOUND", message: "Vendor profile not found." } };
  }

  const data = parsed.data;
  const db = getDb();
  const catalogRepo = createCatalogRepository(db);
  const category = await catalogRepo.findCategoryById(data.categoryId);
  if (!category || category.kind !== "service") {
    return {
      ok: false,
      error: { code: "CATEGORY_NOT_FOUND", message: "Service category not found." },
    };
  }
  if (!category.active) {
    return {
      ok: false,
      error: { code: "CONFLICT", message: "That category is not currently accepting listings." },
    };
  }

  if (data.publish) {
    const eligibility = await checkPublishEligibility(
      db,
      gate.session.identity.user.id,
      data.categoryId,
    );
    if (!eligibility.ok) {
      return { ok: false, error: eligibility.error };
    }
  }

  try {
    const vendorRepo = createVendorRepository(db);
    let service = await vendorRepo.insertService({
      vendorId: vendor.id as string,
      categoryId: data.categoryId,
      title: data.title,
      description: data.description ?? null,
      durationMinutes: data.durationMinutes,
      price: money(data.priceMinor),
      bookingModel: data.bookingModel,
      addOns: data.addOns ?? null,
      depositMinor: data.depositMinor ?? null,
    });

    if (data.publish) {
      const activated = await vendorRepo.setServiceStatus(service.id as string, "active");
      if (activated) {
        service = activated;
        try {
          await inngest.send({
            name: "ai/listing.published",
            data: { serviceId: activated.id, vendorId: vendor.id as string },
          });
        } catch (inngestErr) {
          logger.warn("failed to enqueue ai/listing.published", {
            serviceId: activated.id,
            error: inngestErr instanceof Error ? inngestErr.message : String(inngestErr),
          });
        }
      }
    }

    logger.info("service created", {
      vendorId: vendor.id,
      serviceId: service.id,
      listingStatus: service.listingStatus,
    });
    revalidateVendorPaths(vendor.slug);
    return { ok: true, data: service };
  } catch (error) {
    logger.error("service create failed", {
      vendorId: vendor.id,
      error: error instanceof Error ? error.message : "unknown",
    });
    return { ok: false, error: { code: "INTERNAL_ERROR", message: "Could not create service." } };
  }
}

// ─── Action: update service ───────────────────────────────────────────────────

export async function updateServiceAction(
  id: string,
  input: z.input<typeof UpdateServiceSchema>,
): Promise<VendorActionResult<VendorService>> {
  const gate = await requireRole("vendor", {});
  if (!gate.allowed) {
    return { ok: false, error: { code: "FORBIDDEN", message: "Vendor role required." } };
  }

  const parsedId = ServiceIdSchema.safeParse(id);
  const parsed = UpdateServiceSchema.safeParse(input);
  if (!parsedId.success || !parsed.success) {
    return {
      ok: false,
      error: {
        code: "VALIDATION_ERROR",
        message: parsed.success
          ? "Invalid service ID."
          : (parsed.error.issues[0]?.message ?? "Invalid service data."),
      },
    };
  }

  const vendor = gate.session.identity.vendorProfile;
  if (!vendor) {
    return { ok: false, error: { code: "NOT_FOUND", message: "Vendor profile not found." } };
  }

  const db = getDb();
  const vendorRepo = createVendorRepository(db);
  const existing = await vendorRepo.findServiceById(parsedId.data);
  if (!existing) {
    return { ok: false, error: { code: "NOT_FOUND", message: "Service not found." } };
  }
  if ((existing.vendorId as string) !== (vendor.id as string)) {
    return { ok: false, error: { code: "FORBIDDEN", message: "You do not own this service." } };
  }

  const data = parsed.data;

  if (data.categoryId) {
    const catalogRepo = createCatalogRepository(db);
    const cat = await catalogRepo.findCategoryById(data.categoryId);
    if (!cat || cat.kind !== "service") {
      return { ok: false, error: { code: "NOT_FOUND", message: "Service category not found." } };
    }
  }

  try {
    const updated = await vendorRepo.updateService(parsedId.data, {
      title: data.title,
      description: data.description,
      durationMinutes: data.durationMinutes,
      price: data.priceMinor !== undefined ? money(data.priceMinor) : undefined,
      bookingModel: data.bookingModel,
      categoryId: data.categoryId,
      addOns: data.addOns,
      depositMinor: data.depositMinor,
      leadTimeMinutes: data.leadTimeMinutes,
      bufferMinutes: data.bufferMinutes,
    });

    if (!updated) {
      return {
        ok: false,
        error: { code: "NOT_FOUND", message: "Service not found after update." },
      };
    }

    logger.info("service updated", { vendorId: vendor.id, serviceId: parsedId.data });
    const contentChanged =
      data.title !== undefined ||
      data.description !== undefined ||
      data.categoryId !== undefined ||
      data.priceMinor !== undefined ||
      data.durationMinutes !== undefined;
    if (updated.listingStatus === "active" && contentChanged) {
      try {
        await inngest.send({
          name: "ai/listing.published",
          data: { serviceId: updated.id, vendorId: vendor.id as string },
        });
      } catch (inngestErr) {
        logger.warn("failed to enqueue ai/listing.published", {
          serviceId: updated.id,
          error: inngestErr instanceof Error ? inngestErr.message : String(inngestErr),
        });
      }
    }
    if (data.leadTimeMinutes !== undefined || data.bufferMinutes !== undefined) {
      await emitAvailabilityChanged(vendor.id as string, upcomingDates());
      revalidatePath("/vendor/availability");
    }
    revalidateVendorPaths(vendor.slug);
    return { ok: true, data: updated };
  } catch (error) {
    logger.error("service update failed", {
      vendorId: vendor.id,
      serviceId: parsedId.data,
      error: error instanceof Error ? error.message : "unknown",
    });
    return { ok: false, error: { code: "INTERNAL_ERROR", message: "Could not update service." } };
  }
}

// ─── Action: set service status ───────────────────────────────────────────────

export async function setServiceStatusAction(
  id: string,
  status: "draft" | "active" | "paused" | "deleted",
): Promise<VendorActionResult<VendorService>> {
  const gate = await requireRole("vendor", {});
  if (!gate.allowed) {
    return { ok: false, error: { code: "FORBIDDEN", message: "Vendor role required." } };
  }

  const parsed = SetServiceStatusSchema.safeParse({ id, status });
  if (!parsed.success) {
    return { ok: false, error: { code: "VALIDATION_ERROR", message: "Invalid status request." } };
  }

  const vendor = gate.session.identity.vendorProfile;
  if (!vendor) {
    return { ok: false, error: { code: "NOT_FOUND", message: "Vendor profile not found." } };
  }

  const vendorRepo = createVendorRepository(getDb());
  const existing = await vendorRepo.findServiceById(parsed.data.id);
  if (!existing) {
    return { ok: false, error: { code: "NOT_FOUND", message: "Service not found." } };
  }
  if ((existing.vendorId as string) !== (vendor.id as string)) {
    return { ok: false, error: { code: "FORBIDDEN", message: "You do not own this service." } };
  }

  // Publish guard (U20 / U21): block publish if vendor is not verified
  if (parsed.data.status === "active") {
    const eligibility = await checkPublishEligibility(
      getDb(),
      gate.session.identity.user.id,
      existing.categoryId as string | null | undefined,
    );
    if (!eligibility.ok) {
      return { ok: false, error: eligibility.error };
    }
  }

  try {
    const updated = await vendorRepo.setServiceStatus(parsed.data.id, parsed.data.status);
    if (!updated) {
      return {
        ok: false,
        error: { code: "NOT_FOUND", message: "Service not found after status update." },
      };
    }
    logger.info("service status set", {
      vendorId: vendor.id,
      serviceId: parsed.data.id,
      status: parsed.data.status,
    });
    if (updated.listingStatus === "active") {
      try {
        await inngest.send({
          name: "ai/listing.published",
          data: { serviceId: updated.id, vendorId: vendor.id as string },
        });
      } catch (inngestErr) {
        logger.warn("failed to enqueue ai/listing.published", {
          serviceId: updated.id,
          error: inngestErr instanceof Error ? inngestErr.message : String(inngestErr),
        });
      }
    }
    revalidateVendorPaths(vendor.slug);
    return { ok: true, data: updated };
  } catch (error) {
    logger.error("service status update failed", {
      vendorId: vendor.id,
      serviceId: parsed.data.id,
      error: error instanceof Error ? error.message : "unknown",
    });
    return {
      ok: false,
      error: { code: "INTERNAL_ERROR", message: "Could not update service status." },
    };
  }
}
