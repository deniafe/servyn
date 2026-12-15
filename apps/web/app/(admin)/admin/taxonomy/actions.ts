"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { asUserId } from "@servyn/core";
import { getDb } from "@servyn/db";
import { createAdminRepository } from "@servyn/domain-admin";
import { createCatalogRepository, createCatalogService } from "@servyn/domain-catalog";
import type { CategoryTint } from "@servyn/shared";
import { createApiLogger } from "@/lib/api-guard";
import { requireAdminPermission } from "@/lib/auth";

const logger = createApiLogger("admin.taxonomy.actions");

// ─── Helpers ──────────────────────────────────────────────────────────────────

function revalidateTaxonomyPaths() {
  revalidatePath("/admin/taxonomy");
  revalidatePath("/categories");
  revalidatePath("/services");
  revalidatePath("/market");
}

function emptyToNull(value: FormDataEntryValue | null): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function emptyToUndefined(value: FormDataEntryValue | null): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

async function getAdminContext() {
  const gate = await requireAdminPermission("admin.taxonomy.manage");
  if (!gate.allowed) {
    throw new Error("403");
  }
  const db = getDb();
  return {
    service: createCatalogService(createCatalogRepository(db)),
    auditRepo: createAdminRepository(db),
    adminUserId: asUserId(gate.session.identity.user.id),
  };
}

type ActionResult = { ok: boolean; error?: string };

// ─── Category actions ──────────────────────────────────────────────────────────

const CreateCategorySchema = z.object({
  name: z.string().trim().min(2).max(80),
  slug: z.string().trim().optional(),
  kind: z.enum(["service", "product"]),
  parentId: z.string().optional().nullable(),
  trustTier: z.enum(["standard", "enhanced"]).optional(),
  description: z.string().trim().max(500).optional().nullable(),
  tint: z
    .enum(["peach", "blush", "mint", "sky", "lav", "butter", "rose", "sage"])
    .optional()
    .nullable(),
  icon: z.string().trim().optional().nullable(),
  sortOrder: z.number().int().optional(),
});

const UpdateCategorySchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(2).max(80).optional(),
  slug: z.string().trim().optional(),
  parentId: z.string().optional().nullable(),
  trustTier: z.enum(["standard", "enhanced"]).optional(),
  description: z.string().trim().max(500).optional().nullable(),
  tint: z
    .enum(["peach", "blush", "mint", "sky", "lav", "butter", "rose", "sage"])
    .optional()
    .nullable(),
  icon: z.string().trim().optional().nullable(),
  sortOrder: z.number().int().optional(),
  active: z.boolean().optional(),
});

const ReorderCategorySchema = z.object({
  id: z.string().min(1),
  direction: z.enum(["up", "down"]),
});

const ToggleCategoryActiveSchema = z.object({
  id: z.string().min(1),
  active: z.boolean(),
});

const DeleteCategorySchema = z.object({
  id: z.string().min(1),
});

export async function createCategoryAction(formData: FormData): Promise<ActionResult> {
  let ctx: Awaited<ReturnType<typeof getAdminContext>>;
  try {
    ctx = await getAdminContext();
  } catch {
    return { ok: false, error: "Unauthorised" };
  }

  const raw = {
    name: formData.get("name"),
    slug: emptyToUndefined(formData.get("slug")),
    kind: formData.get("kind"),
    parentId: emptyToNull(formData.get("parentId")),
    trustTier: emptyToUndefined(formData.get("trustTier")),
    description: emptyToNull(formData.get("description")),
    tint: emptyToNull(formData.get("tint")),
    icon: emptyToNull(formData.get("icon")),
  };

  const parsed = CreateCategorySchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }

  try {
    const result = await ctx.service.createCategory({
      ...parsed.data,
      tint: (parsed.data.tint as CategoryTint | null | undefined) ?? null,
    });
    if (!result.ok) return { ok: false, error: result.error.message };

    await ctx.auditRepo.insertAuditLogEntry({
      actorId: ctx.adminUserId,
      action: "taxonomy.category.create",
      resourceType: "category",
      resourceId: String(result.value.id),
      metadata: {
        after: {
          slug: result.value.slug,
          name: result.value.name,
          kind: result.value.kind,
        },
      },
      at: Date.now(),
    });
    revalidateTaxonomyPaths();
    return { ok: true };
  } catch (error) {
    logger.error("createCategoryAction failed", {
      error: error instanceof Error ? error.message : "unknown",
    });
    return { ok: false, error: "Could not create category. Please try again." };
  }
}

export async function updateCategoryAction(formData: FormData): Promise<ActionResult> {
  let ctx: Awaited<ReturnType<typeof getAdminContext>>;
  try {
    ctx = await getAdminContext();
  } catch {
    return { ok: false, error: "Unauthorised" };
  }

  const raw = {
    id: formData.get("id"),
    name: emptyToUndefined(formData.get("name")),
    slug: emptyToUndefined(formData.get("slug")),
    // Only include parentId when explicitly submitted so editing a subcategory
    // does not overwrite its parentId to null.
    ...(formData.has("parentId") ? { parentId: emptyToNull(formData.get("parentId")) } : {}),
    trustTier: emptyToUndefined(formData.get("trustTier")),
    description: emptyToNull(formData.get("description")),
    tint: emptyToNull(formData.get("tint")),
    icon: emptyToNull(formData.get("icon")),
    active: formData.get("active") !== null ? formData.get("active") === "true" : undefined,
  };

  const parsed = UpdateCategorySchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }

  const { id, ...patch } = parsed.data;
  try {
    const result = await ctx.service.updateCategory(id, {
      ...patch,
      tint: (patch.tint as CategoryTint | null | undefined) ?? null,
    });
    if (!result.ok) return { ok: false, error: result.error.message };

    await ctx.auditRepo.insertAuditLogEntry({
      actorId: ctx.adminUserId,
      action: "taxonomy.category.update",
      resourceType: "category",
      resourceId: id,
      metadata: {
        after: { slug: result.value.slug, name: result.value.name, active: result.value.active },
      },
      at: Date.now(),
    });
    revalidateTaxonomyPaths();
    return { ok: true };
  } catch (error) {
    logger.error("updateCategoryAction failed", {
      id,
      error: error instanceof Error ? error.message : "unknown",
    });
    return { ok: false, error: "Could not update category. Please try again." };
  }
}

export async function reorderCategoryAction(
  id: string,
  direction: "up" | "down",
): Promise<ActionResult> {
  let ctx: Awaited<ReturnType<typeof getAdminContext>>;
  try {
    ctx = await getAdminContext();
  } catch {
    return { ok: false, error: "Unauthorised" };
  }

  const parsed = ReorderCategorySchema.safeParse({ id, direction });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }

  try {
    const result = await ctx.service.reorderCategory(parsed.data.id, parsed.data.direction);
    if (!result.ok) return { ok: false, error: result.error.message };

    await ctx.auditRepo.insertAuditLogEntry({
      actorId: ctx.adminUserId,
      action: "taxonomy.category.reorder",
      resourceType: "category",
      resourceId: parsed.data.id,
      metadata: { after: { direction: parsed.data.direction, sortOrder: result.value.sortOrder } },
      at: Date.now(),
    });
    revalidateTaxonomyPaths();
    return { ok: true };
  } catch (error) {
    logger.error("reorderCategoryAction failed", {
      id: parsed.data.id,
      error: error instanceof Error ? error.message : "unknown",
    });
    return { ok: false, error: "Could not reorder category. Please try again." };
  }
}

export async function toggleCategoryActiveAction(
  id: string,
  active: boolean,
): Promise<ActionResult> {
  let ctx: Awaited<ReturnType<typeof getAdminContext>>;
  try {
    ctx = await getAdminContext();
  } catch {
    return { ok: false, error: "Unauthorised" };
  }

  const parsed = ToggleCategoryActiveSchema.safeParse({ id, active });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }

  try {
    const result = await ctx.service.setCategoryActive(parsed.data.id, parsed.data.active);
    if (!result.ok) return { ok: false, error: result.error.message };

    await ctx.auditRepo.insertAuditLogEntry({
      actorId: ctx.adminUserId,
      action: "taxonomy.category.toggle_active",
      resourceType: "category",
      resourceId: parsed.data.id,
      metadata: { after: { active: parsed.data.active } },
      at: Date.now(),
    });
    revalidateTaxonomyPaths();
    return { ok: true };
  } catch (error) {
    logger.error("toggleCategoryActiveAction failed", {
      id: parsed.data.id,
      error: error instanceof Error ? error.message : "unknown",
    });
    return { ok: false, error: "Could not update category status. Please try again." };
  }
}

export async function deleteCategoryAction(id: string): Promise<ActionResult> {
  let ctx: Awaited<ReturnType<typeof getAdminContext>>;
  try {
    ctx = await getAdminContext();
  } catch {
    return { ok: false, error: "Unauthorised" };
  }

  const parsed = DeleteCategorySchema.safeParse({ id });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }

  try {
    const result = await ctx.service.deleteCategory(parsed.data.id);
    if (!result.ok) return { ok: false, error: result.error.message };

    await ctx.auditRepo.insertAuditLogEntry({
      actorId: ctx.adminUserId,
      action: "taxonomy.category.delete",
      resourceType: "category",
      resourceId: parsed.data.id,
      at: Date.now(),
    });
    revalidateTaxonomyPaths();
    return { ok: true };
  } catch (error) {
    logger.error("deleteCategoryAction failed", {
      id: parsed.data.id,
      error: error instanceof Error ? error.message : "unknown",
    });
    return { ok: false, error: "Could not delete category. Please try again." };
  }
}

// ─── Location actions ──────────────────────────────────────────────────────────

const CreateLocationSchema = z.object({
  name: z.string().trim().min(2).max(60),
  slug: z.string().trim().optional(),
  kind: z.enum(["city", "area"]),
  parentSlug: z.string().trim().optional().nullable(),
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  sortOrder: z.coerce.number().int().optional(),
});

const UpdateLocationSchema = z.object({
  slug: z.string().min(1),
  name: z.string().trim().min(2).max(60).optional(),
  newSlug: z.string().trim().optional(),
  active: z.boolean().optional(),
  lat: z.coerce.number().min(-90).max(90).optional(),
  lng: z.coerce.number().min(-180).max(180).optional(),
});

const ToggleLocationSchema = z.object({
  slug: z.string().min(1),
  active: z.boolean(),
});

export async function createLocationAction(formData: FormData): Promise<ActionResult> {
  let ctx: Awaited<ReturnType<typeof getAdminContext>>;
  try {
    ctx = await getAdminContext();
  } catch {
    return { ok: false, error: "Unauthorised" };
  }

  const raw = {
    name: formData.get("name"),
    slug: emptyToUndefined(formData.get("slug")),
    kind: formData.get("kind"),
    parentSlug: emptyToNull(formData.get("parentSlug")),
    lat: formData.get("lat"),
    lng: formData.get("lng"),
    sortOrder: emptyToUndefined(formData.get("sortOrder")),
  };

  const parsed = CreateLocationSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }

  try {
    const result = await ctx.service.createLocation({
      name: parsed.data.name,
      slug: parsed.data.slug,
      kind: parsed.data.kind,
      parentSlug: parsed.data.parentSlug,
      center: { lat: parsed.data.lat, lng: parsed.data.lng },
      sortOrder: parsed.data.sortOrder,
    });
    if (!result.ok) return { ok: false, error: result.error.message };

    await ctx.auditRepo.insertAuditLogEntry({
      actorId: ctx.adminUserId,
      action: "taxonomy.location.create",
      resourceType: "location",
      resourceId: String(result.value.id),
      metadata: {
        after: { slug: result.value.slug, name: result.value.name, kind: result.value.kind },
      },
      at: Date.now(),
    });
    revalidateTaxonomyPaths();
    return { ok: true };
  } catch (error) {
    logger.error("createLocationAction failed", {
      error: error instanceof Error ? error.message : "unknown",
    });
    return { ok: false, error: "Could not create location. Please try again." };
  }
}

export async function updateLocationAction(formData: FormData): Promise<ActionResult> {
  let ctx: Awaited<ReturnType<typeof getAdminContext>>;
  try {
    ctx = await getAdminContext();
  } catch {
    return { ok: false, error: "Unauthorised" };
  }

  const raw = {
    slug: formData.get("slug"),
    name: emptyToUndefined(formData.get("name")),
    newSlug: emptyToUndefined(formData.get("newSlug")),
    active: formData.get("active") !== null ? formData.get("active") === "true" : undefined,
    lat: emptyToUndefined(formData.get("lat")),
    lng: emptyToUndefined(formData.get("lng")),
  };

  const parsed = UpdateLocationSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }

  const { slug, newSlug, lat, lng, ...rest } = parsed.data;
  try {
    const result = await ctx.service.updateLocation(slug, {
      ...rest,
      ...(newSlug !== undefined ? { slug: newSlug } : {}),
      ...(lat !== undefined && lng !== undefined ? { center: { lat, lng } } : {}),
    });
    if (!result.ok) return { ok: false, error: result.error.message };

    await ctx.auditRepo.insertAuditLogEntry({
      actorId: ctx.adminUserId,
      action: "taxonomy.location.update",
      resourceType: "location",
      resourceId: newSlug ?? slug,
      metadata: { after: { slug: newSlug ?? slug, name: rest.name } },
      at: Date.now(),
    });
    revalidateTaxonomyPaths();
    return { ok: true };
  } catch (error) {
    logger.error("updateLocationAction failed", {
      slug,
      error: error instanceof Error ? error.message : "unknown",
    });
    return { ok: false, error: "Could not update location. Please try again." };
  }
}

export async function toggleLocationAction(slug: string, active: boolean): Promise<ActionResult> {
  let ctx: Awaited<ReturnType<typeof getAdminContext>>;
  try {
    ctx = await getAdminContext();
  } catch {
    return { ok: false, error: "Unauthorised" };
  }

  const parsed = ToggleLocationSchema.safeParse({ slug, active });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }

  try {
    const result = await ctx.service.updateLocation(parsed.data.slug, {
      active: parsed.data.active,
    });
    if (!result.ok) return { ok: false, error: result.error.message };

    await ctx.auditRepo.insertAuditLogEntry({
      actorId: ctx.adminUserId,
      action: "taxonomy.location.toggle_active",
      resourceType: "location",
      resourceId: parsed.data.slug,
      metadata: { after: { active: parsed.data.active } },
      at: Date.now(),
    });
    revalidateTaxonomyPaths();
    return { ok: true };
  } catch (error) {
    logger.error("toggleLocationAction failed", {
      slug: parsed.data.slug,
      error: error instanceof Error ? error.message : "unknown",
    });
    return { ok: false, error: "Could not update location status. Please try again." };
  }
}

export async function deleteLocationAction(slug: string): Promise<ActionResult> {
  let ctx: Awaited<ReturnType<typeof getAdminContext>>;
  try {
    ctx = await getAdminContext();
  } catch {
    return { ok: false, error: "Unauthorised" };
  }

  const trimmed = slug.trim();
  if (!trimmed) {
    return { ok: false, error: "Invalid location slug" };
  }

  try {
    const result = await ctx.service.deleteLocation(trimmed);
    if (!result.ok) return { ok: false, error: result.error.message };

    await ctx.auditRepo.insertAuditLogEntry({
      actorId: ctx.adminUserId,
      action: "taxonomy.location.delete",
      resourceType: "location",
      resourceId: trimmed,
      metadata: { before: { slug: trimmed } },
      at: Date.now(),
    });
    revalidateTaxonomyPaths();
    return { ok: true };
  } catch (error) {
    logger.error("deleteLocationAction failed", {
      slug: trimmed,
      error: error instanceof Error ? error.message : "unknown",
    });
    return { ok: false, error: "Could not delete location. Please try again." };
  }
}
