import "server-only";
import { AppError, asCategoryId, err, ok, type Result } from "@servyn/core";
import type { CategoryTint, CategoryNodeDto, LocationDto } from "@servyn/shared";
import type { CatalogRepository, Category, Location } from "./repository";
import { ancestorIds, buildCategoryTree } from "./category-tree";
import { toLocationDto } from "./repository";

const TINTS: ReadonlySet<string> = new Set([
  "peach",
  "blush",
  "mint",
  "sky",
  "lav",
  "butter",
  "rose",
  "sage",
]);

const ICON_KEYS: ReadonlySet<string> = new Set([
  "scissors",
  "sparkles",
  "party-popper",
  "palette",
  "armchair",
  "music",
  "utensils",
  "cake",
  "baby",
  "shirt",
  "wrench",
  "heart-handshake",
  "store",
  "shopping-basket",
  "home",
  "chef-hat",
]);

export function slugifyCategory(input: string): string {
  return (
    input
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 50) || "category"
  );
}

export interface CreateCategoryInput {
  name: string;
  slug?: string;
  kind: "service" | "product";
  parentId?: string | null;
  trustTier?: "standard" | "enhanced";
  description?: string | null;
  tint?: CategoryTint | null;
  icon?: string | null;
  sortOrder?: number;
}

export interface UpdateCategoryInput {
  name?: string;
  slug?: string;
  parentId?: string | null;
  trustTier?: "standard" | "enhanced";
  description?: string | null;
  tint?: CategoryTint | null;
  icon?: string | null;
  sortOrder?: number;
  active?: boolean;
}

/**
 * Admin-facing catalog taxonomy service. All mutations are validated,
 * slug-uniqueness-checked and cycle-guarded; categories referenced by
 * listings can only be deactivated, never hard-deleted (AD-44).
 */
export function createCatalogService(repo: CatalogRepository) {
  return {
    /**
     * Full category tree (optionally one kind). By default includes inactive
     * categories (for admin); pass `{ activeOnly: true }` for public surfaces.
     */
    async categoryTree(
      kind?: "service" | "product",
      options?: { activeOnly?: boolean },
    ): Promise<CategoryNodeDto[]> {
      const rows = await repo.listCategories(kind);
      const tree = buildCategoryTree(rows);
      if (!options?.activeOnly) return tree;
      const filterActive = (nodes: CategoryNodeDto[]): CategoryNodeDto[] =>
        nodes
          .filter((node) => node.active)
          .map((node) => ({ ...node, children: filterActive(node.children) }));
      return filterActive(tree);
    },

    /** Top-level active categories for public surfaces (filter rails, index). */
    async topLevelCategories(kind: "service" | "product", activeOnly = true): Promise<Category[]> {
      const rows = await repo.listCategories(kind);
      return rows.filter((row) => row.parentId === null && (!activeOnly || row.active));
    },

    async createCategory(input: CreateCategoryInput): Promise<Result<Category, AppError>> {
      const name = input.name.trim();
      if (name.length < 2 || name.length > 80) {
        return err(new AppError("VALIDATION_ERROR", "Category name must be 2–80 characters.", 400));
      }
      const slug = slugifyCategory(input.slug?.trim() || name);
      if (await repo.findCategoryBySlug(slug)) {
        return err(
          new AppError("CONFLICT", `Slug "${slug}" is already taken by another category.`, 409, {
            code: "CATEGORY_SLUG_TAKEN",
          }),
        );
      }
      let parentId: string | null = null;
      if (input.parentId) {
        const parent = await repo.findCategoryById(input.parentId);
        if (!parent) {
          return err(new AppError("NOT_FOUND", "Parent category not found.", 404));
        }
        if (parent.kind !== input.kind) {
          return err(
            new AppError("VALIDATION_ERROR", "A category and its parent must share a kind.", 400),
          );
        }
        parentId = input.parentId;
      }
      if (input.tint && !TINTS.has(input.tint)) {
        return err(new AppError("VALIDATION_ERROR", `Unknown tint "${input.tint}".`, 400));
      }
      if (input.icon && !ICON_KEYS.has(input.icon)) {
        return err(new AppError("VALIDATION_ERROR", `Unknown icon key "${input.icon}".`, 400));
      }
      const sortOrder =
        input.sortOrder ?? (await repo.listSiblingOrder(parentId, input.kind)).length + 1;
      const created = await repo.insertCategory({
        parentId,
        slug,
        name,
        kind: input.kind,
        trustTier: input.trustTier ?? "standard",
        description: input.description?.trim() || null,
        tint: input.tint ?? null,
        icon: input.icon ?? null,
        sortOrder,
        active: true,
      });
      return ok(created);
    },

    async updateCategory(
      id: string,
      input: UpdateCategoryInput,
    ): Promise<Result<Category, AppError>> {
      const existing = await repo.findCategoryById(id);
      if (!existing) {
        return err(new AppError("NOT_FOUND", "Category not found.", 404));
      }
      const patch: Parameters<CatalogRepository["updateCategory"]>[1] = {};
      if (input.name !== undefined) {
        const name = input.name.trim();
        if (name.length < 2 || name.length > 80) {
          return err(
            new AppError("VALIDATION_ERROR", "Category name must be 2–80 characters.", 400),
          );
        }
        patch.name = name;
      }
      if (input.slug !== undefined) {
        const slug = slugifyCategory(input.slug);
        const owner = await repo.findCategoryBySlug(slug);
        if (owner && (owner.id as string) !== id) {
          return err(
            new AppError("CONFLICT", `Slug "${slug}" is already taken by another category.`, 409, {
              code: "CATEGORY_SLUG_TAKEN",
            }),
          );
        }
        patch.slug = slug;
      }
      if (input.parentId !== undefined) {
        if (input.parentId === null) {
          patch.parentId = null;
        } else {
          if (input.parentId === id) {
            return err(
              new AppError("VALIDATION_ERROR", "A category cannot be its own parent.", 400, {
                code: "CATEGORY_CYCLE",
              }),
            );
          }
          const all = await repo.listCategories();
          // The new parent must not be a descendant of the category being moved.
          if (ancestorIds(all, input.parentId).includes(id)) {
            return err(
              new AppError(
                "VALIDATION_ERROR",
                "A category cannot be moved under one of its own descendants.",
                400,
                { code: "CATEGORY_CYCLE" },
              ),
            );
          }
          const parent = await repo.findCategoryById(input.parentId);
          if (!parent) {
            return err(new AppError("NOT_FOUND", "Parent category not found.", 404));
          }
          if (parent.kind !== existing.kind) {
            return err(
              new AppError("VALIDATION_ERROR", "A category and its parent must share a kind.", 400),
            );
          }
          patch.parentId = asCategoryId(input.parentId);
        }
      }
      if (input.trustTier !== undefined) patch.trustTier = input.trustTier;
      if (input.description !== undefined) patch.description = input.description?.trim() || null;
      if (input.tint !== undefined) {
        if (input.tint !== null && !TINTS.has(input.tint)) {
          return err(new AppError("VALIDATION_ERROR", `Unknown tint "${input.tint}".`, 400));
        }
        patch.tint = input.tint;
      }
      if (input.icon !== undefined) {
        if (input.icon !== null && !ICON_KEYS.has(input.icon)) {
          return err(new AppError("VALIDATION_ERROR", `Unknown icon key "${input.icon}".`, 400));
        }
        patch.icon = input.icon;
      }
      if (input.sortOrder !== undefined) patch.sortOrder = input.sortOrder;
      if (input.active !== undefined) patch.active = input.active;
      const updated = await repo.updateCategory(id, patch);
      if (!updated) return err(new AppError("NOT_FOUND", "Category not found.", 404));
      return ok(updated);
    },

    /**
     * Move a category up (-1) or down (+1) within its sibling set (scoped by
     * `parentId` and `kind`). Normalises sequential `sortOrder` (`1..N`) for
     * changed siblings so duplicate `sortOrder` values never cause a no-op.
     */
    async reorderCategory(
      id: string,
      direction: "up" | "down",
    ): Promise<Result<Category, AppError>> {
      const existing = await repo.findCategoryById(id);
      if (!existing) {
        return err(new AppError("NOT_FOUND", "Category not found.", 404));
      }
      const siblings = await repo.listSiblingOrder(
        existing.parentId === null ? null : existing.parentId,
        existing.kind,
      );
      const index = siblings.findIndex((s) => s.id === id);
      if (index === -1) {
        return err(new AppError("NOT_FOUND", "Category not found in its sibling set.", 404));
      }
      const targetIndex = direction === "up" ? index - 1 : index + 1;
      if (targetIndex < 0 || targetIndex >= siblings.length) {
        return ok(existing); // already at the boundary — no-op
      }

      const reordered = [...siblings];
      const [moved] = reordered.splice(index, 1);
      if (!moved) return ok(existing);
      reordered.splice(targetIndex, 0, moved);

      let updatedTarget: Category | null = null;
      for (let i = 0; i < reordered.length; i++) {
        const sibling = reordered[i]!;
        const desiredOrder = i + 1;
        if (sibling.sortOrder !== desiredOrder || sibling.id === id) {
          const saved = await repo.updateCategory(sibling.id, { sortOrder: desiredOrder });
          if (sibling.id === id) updatedTarget = saved;
        }
      }
      if (!updatedTarget) return err(new AppError("NOT_FOUND", "Category not found.", 404));
      return ok(updatedTarget);
    },

    /** Deactivate (soft-hide) — always allowed, reversible. */
    async setCategoryActive(id: string, active: boolean): Promise<Result<Category, AppError>> {
      const updated = await repo.updateCategory(id, { active });
      if (!updated) return err(new AppError("NOT_FOUND", "Category not found.", 404));
      return ok(updated);
    },

    /**
     * Hard delete, guarded: refused when services, products or live listings
     * reference the category, or when it has children. Callers should fall
     * back to deactivate (CATEGORY_IN_USE).
     */
    async deleteCategory(id: string): Promise<Result<null, AppError>> {
      const existing = await repo.findCategoryById(id);
      if (!existing) {
        return err(new AppError("NOT_FOUND", "Category not found.", 404));
      }
      const [serviceCount, productCount, listingCount, childCount] = await Promise.all([
        repo.countServicesByCategory(id),
        repo.countProductsByCategory(id),
        repo.countLiveListingsByCategory(id),
        repo.countChildCategories(id),
      ]);
      if (childCount > 0) {
        return err(
          new AppError("CONFLICT", "Category has subcategories; move or delete them first.", 409, {
            code: "CATEGORY_IN_USE",
          }),
        );
      }
      if (serviceCount + productCount + listingCount > 0) {
        return err(
          new AppError(
            "CONFLICT",
            "Category is used by existing listings; deactivate it instead.",
            409,
            { code: "CATEGORY_IN_USE", usage: { serviceCount, productCount, listingCount } },
          ),
        );
      }
      await repo.deleteCategory(id);
      return ok(null);
    },

    // ─── Locations ─────────────────────────────────────────────────────────
    async listLocations(activeOnly = false): Promise<LocationDto[]> {
      const rows = await repo.listLocations(activeOnly);
      return rows.map(toLocationDto);
    },

    async createLocation(input: {
      slug?: string;
      name: string;
      kind: "city" | "area";
      parentSlug?: string | null;
      center: { lat: number; lng: number };
      sortOrder?: number;
    }): Promise<Result<Location, AppError>> {
      const name = input.name.trim();
      if (name.length < 2 || name.length > 60) {
        return err(new AppError("VALIDATION_ERROR", "Location name must be 2–60 characters.", 400));
      }
      const slug = slugifyCategory(input.slug?.trim() || name);
      if (await repo.findLocationBySlug(slug)) {
        return err(
          new AppError("CONFLICT", `Slug "${slug}" is already taken by another location.`, 409),
        );
      }
      let parentId: string | null = null;
      if (input.parentSlug) {
        const parent = await repo.findLocationBySlug(input.parentSlug);
        if (!parent) {
          return err(new AppError("NOT_FOUND", "Parent location not found.", 404));
        }
        if (parent.kind !== "city") {
          return err(new AppError("VALIDATION_ERROR", "An area's parent must be a city.", 400));
        }
        parentId = parent.id;
      }
      if (input.kind === "area" && !parentId) {
        return err(
          new AppError("VALIDATION_ERROR", "An area must belong to a city (parentSlug).", 400),
        );
      }
      const created = await repo.insertLocation({
        slug,
        name,
        kind: input.kind,
        parentId,
        center: input.center,
        sortOrder: input.sortOrder ?? 0,
      });
      return ok(created);
    },

    async updateLocation(
      slug: string,
      patch: {
        name?: string;
        slug?: string;
        active?: boolean;
        sortOrder?: number;
        center?: { lat: number; lng: number };
      },
    ): Promise<Result<null, AppError>> {
      const existing = await repo.findLocationBySlug(slug);
      if (!existing) {
        return err(new AppError("NOT_FOUND", "Location not found.", 404));
      }
      if (patch.slug !== undefined && patch.slug !== slug) {
        const owner = await repo.findLocationBySlug(patch.slug);
        if (owner) {
          return err(new AppError("CONFLICT", `Slug "${patch.slug}" is already taken.`, 409));
        }
      }
      const updated = await repo.updateLocation(existing.id, patch);
      if (!updated) return err(new AppError("NOT_FOUND", "Location not found.", 404));
      return ok(null);
    },

    async deleteLocation(slug: string): Promise<Result<null, AppError>> {
      const existing = await repo.findLocationBySlug(slug);
      if (!existing) {
        return err(new AppError("NOT_FOUND", "Location not found.", 404));
      }
      const childCount = await repo.countChildLocations(existing.id);
      if (childCount > 0) {
        return err(
          new AppError(
            "CONFLICT",
            `Delete the ${childCount} area(s) under "${existing.name}" first.`,
            409,
          ),
        );
      }
      const deleted = await repo.deleteLocation(existing.id);
      if (!deleted) return err(new AppError("NOT_FOUND", "Location not found.", 404));
      return ok(null);
    },
  };
}

export type CatalogService = ReturnType<typeof createCatalogService>;
