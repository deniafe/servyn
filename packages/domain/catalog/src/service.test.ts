import { describe, it, expect, vi } from "vitest";
import { createCatalogService, slugifyCategory } from "./service";
import { asCategoryId, asLocationId } from "@servyn/core";
import type { CatalogRepository, Category, Location } from "./repository";

function cat(
  overrides: Partial<Omit<Category, "id" | "parentId">> & {
    id: string;
    slug: string;
    parentId?: string | null;
  },
): Category {
  return {
    name: overrides.slug,
    kind: "service",
    trustTier: "standard",
    description: null,
    tint: null,
    icon: null,
    sortOrder: 1,
    active: true,
    createdAt: new Date(),
    ...overrides,
    id: asCategoryId(overrides.id),
    parentId: overrides.parentId != null ? asCategoryId(overrides.parentId) : null,
    slug: overrides.slug,
  };
}

function loc(overrides: Partial<Location> & { slug: string; name: string }): Location {
  return {
    kind: "area",
    parentSlug: "manchester",
    center: { lat: 53.46, lng: -2.25 },
    active: true,
    sortOrder: 1,
    ...overrides,
    id: asLocationId(overrides.id ?? "loc-1"),
    slug: overrides.slug,
    name: overrides.name,
  };
}

function makeRepo(rows: Category[] = []) {
  return {
    findCategoryBySlug: vi.fn((slug: string) =>
      Promise.resolve(rows.find((r) => r.slug === slug) ?? null),
    ),
    findCategoryById: vi.fn((id: string) =>
      Promise.resolve(rows.find((r) => String(r.id) === id) ?? null),
    ),
    listCategories: vi.fn(() => Promise.resolve(rows)),
    insertCategory: vi.fn((data: { slug: string; kind: "service" | "product" }) =>
      Promise.resolve(cat({ id: `new-${data.slug}`, slug: data.slug, kind: data.kind })),
    ),
    updateCategory: vi.fn((id: string, patch: Record<string, unknown>) => {
      const idx = rows.findIndex((r) => String(r.id) === id);
      const found = idx >= 0 ? rows[idx] : undefined;
      if (!found) return Promise.resolve(null);
      const patchedId = String(found.id);
      const patchedSlug = (patch["slug"] as string | undefined) ?? found.slug;
      const rawParent = patch["parentId"] as string | null | undefined;
      const patchedParentId =
        rawParent !== undefined
          ? rawParent
          : found.parentId !== null
            ? String(found.parentId)
            : null;
      const patchedSortOrder = (patch["sortOrder"] as number | undefined) ?? found.sortOrder;
      const catInput = {
        ...Object.fromEntries(
          Object.entries(found).filter(
            ([k]) => !["id", "slug", "parentId", "sortOrder"].includes(k),
          ),
        ),
        id: patchedId,
        slug: patchedSlug,
        parentId: patchedParentId,
        sortOrder: patchedSortOrder,
      };
      const updated = cat(catInput);
      rows[idx] = updated;
      return Promise.resolve(updated);
    }),
    deleteCategory: vi.fn(() => Promise.resolve(true)),
    countServicesByCategory: vi.fn(() => Promise.resolve(0)),
    countProductsByCategory: vi.fn(() => Promise.resolve(0)),
    countLiveListingsByCategory: vi.fn(() => Promise.resolve(0)),
    countChildCategories: vi.fn(() => Promise.resolve(0)),
    listSiblingOrder: vi.fn((parentId: string | null, kind: "service" | "product") =>
      Promise.resolve(
        rows
          .filter(
            (r) =>
              r.kind === kind &&
              (parentId === null ? r.parentId === null : String(r.parentId) === parentId),
          )
          .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))
          .map((r) => ({ id: String(r.id), sortOrder: r.sortOrder })),
      ),
    ),
    findLocationBySlug: vi.fn(() => Promise.resolve(null)),
    findLocationByName: vi.fn(() => Promise.resolve(null)),
    listLocations: vi.fn(() => Promise.resolve([] as Location[])),
    insertLocation: vi.fn(() => Promise.resolve(loc({ slug: "new-loc", name: "New Loc" }))),
    updateLocation: vi.fn(() => Promise.resolve(true)),
  } as unknown as CatalogRepository;
}

describe("slugifyCategory", () => {
  it("produces URL-safe kebab slugs", () => {
    expect(slugifyCategory("Hair & Beauty!")).toBe("hair-beauty");
    expect(slugifyCategory("  DJs & MCs ")).toBe("djs-mcs");
  });
  it("falls back to a default for empty input", () => {
    expect(slugifyCategory("??")).toBe("category");
  });
});

describe("createCategory", () => {
  it("rejects a duplicate slug", async () => {
    const repo = makeRepo([cat({ id: "1", slug: "hair-beauty" })]);
    const service = createCatalogService(repo);
    const result = await service.createCategory({ name: "Hair & Beauty", kind: "service" });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.details?.["code"]).toBe("CATEGORY_SLUG_TAKEN");
    }
  });

  it("rejects a parent of a different kind", async () => {
    const repo = makeRepo([cat({ id: "1", slug: "african-market", kind: "product" })]);
    const service = createCatalogService(repo);
    const result = await service.createCategory({
      name: "Braiding",
      kind: "service",
      parentId: "1",
    });
    expect(result.ok).toBe(false);
  });

  it("rejects an unknown tint", async () => {
    const service = createCatalogService(makeRepo());
    const result = await service.createCategory({
      name: "Test",
      kind: "service",
      tint: "magenta" as "peach",
    });
    expect(result.ok).toBe(false);
  });
});

describe("updateCategory cycle guard", () => {
  it("refuses making a category its own parent", async () => {
    const rows: Category[] = [
      cat({ id: "1", slug: "hair" }),
      cat({ id: "2", slug: "braids", parentId: "1" }),
    ];
    const service = createCatalogService(makeRepo(rows));
    const result = await service.updateCategory("1", { parentId: "1" });
    expect(result.ok).toBe(false);
  });

  it("refuses moving a category under its own descendant", async () => {
    const rows: Category[] = [
      cat({ id: "1", slug: "hair" }),
      cat({ id: "2", slug: "braids", parentId: "1" }),
      cat({ id: "3", slug: "box-braids", parentId: "2" }),
    ];
    const service = createCatalogService(makeRepo(rows));
    const result = await service.updateCategory("1", { parentId: "3" });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.details?.["code"]).toBe("CATEGORY_CYCLE");
    }
  });
});

describe("deleteCategory guards", () => {
  it("refuses to delete a category in use and reports usage", async () => {
    const repo = makeRepo([cat({ id: "1", slug: "hair" })]);
    repo.countServicesByCategory = vi.fn(() => Promise.resolve(3));
    const service = createCatalogService(repo);
    const result = await service.deleteCategory("1");
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.details?.["code"]).toBe("CATEGORY_IN_USE");
      expect(result.error.details?.["usage"]).toEqual({
        serviceCount: 3,
        productCount: 0,
        listingCount: 0,
      });
    }
  });

  it("refuses to delete a category with children", async () => {
    const repo = makeRepo([cat({ id: "1", slug: "hair" })]);
    repo.countChildCategories = vi.fn(() => Promise.resolve(2));
    const service = createCatalogService(repo);
    const result = await service.deleteCategory("1");
    expect(result.ok).toBe(false);
  });

  it("deletes an empty, unreferenced category", async () => {
    const repo = makeRepo([cat({ id: "1", slug: "hair" })]);
    const service = createCatalogService(repo);
    const result = await service.deleteCategory("1");
    expect(result.ok).toBe(true);
  });
});

describe("reorderCategory", () => {
  it("is a no-op at the boundary", async () => {
    const rows: Category[] = [
      cat({ id: "1", slug: "a", sortOrder: 1 }),
      cat({ id: "2", slug: "b", sortOrder: 2 }),
    ];
    const service = createCatalogService(makeRepo(rows));
    const result = await service.reorderCategory("1", "up");
    expect(result.ok).toBe(true);
  });

  it("ignores other kinds and swaps siblings even when sortOrder values are equal", async () => {
    const rows: Category[] = [
      cat({ id: "p1", slug: "african-market", kind: "product", sortOrder: 1 }),
      cat({ id: "s1", slug: "alpha", kind: "service", sortOrder: 1 }),
      cat({ id: "s2", slug: "beta", kind: "service", sortOrder: 1 }),
    ];
    const service = createCatalogService(makeRepo(rows));
    const result = await service.reorderCategory("s2", "up");
    expect(result.ok).toBe(true);
    expect(rows.find((r) => r.id === "s2")?.sortOrder).toBe(1);
    expect(rows.find((r) => r.id === "s1")?.sortOrder).toBe(2);
    expect(rows.find((r) => r.id === "p1")?.sortOrder).toBe(1);
  });
});

describe("locations", () => {
  it("requires an area to have a city parent", async () => {
    const service = createCatalogService(makeRepo());
    const result = await service.createLocation({
      name: "Rusholme",
      kind: "area",
      center: { lat: 53.45, lng: -2.21 },
    });
    expect(result.ok).toBe(false);
  });
});

describe("categoryTree", () => {
  it("excludes inactive roots and inactive children when activeOnly is true", async () => {
    const rows: Category[] = [
      cat({ id: "1", slug: "active-root", active: true, sortOrder: 1 }),
      cat({ id: "2", slug: "inactive-root", active: false, sortOrder: 2 }),
      cat({
        id: "3",
        parentId: asCategoryId("1"),
        slug: "active-child",
        active: true,
        sortOrder: 1,
      }),
      cat({
        id: "4",
        parentId: asCategoryId("1"),
        slug: "inactive-child",
        active: false,
        sortOrder: 2,
      }),
      cat({
        id: "5",
        parentId: asCategoryId("2"),
        slug: "child-of-inactive",
        active: true,
        sortOrder: 1,
      }),
    ];
    const service = createCatalogService(makeRepo(rows));

    const all = await service.categoryTree();
    expect(all.map((n) => n.slug)).toEqual(["active-root", "inactive-root"]);

    const activeOnly = await service.categoryTree(undefined, { activeOnly: true });
    expect(activeOnly).toHaveLength(1);
    expect(activeOnly[0]?.slug).toBe("active-root");
    expect(activeOnly[0]?.children.map((c) => c.slug)).toEqual(["active-child"]);
  });
});
