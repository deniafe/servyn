/**
 * Real-Postgres catalog repository integration tests (runs against the
 * Neon dev database via `pnpm test:db`). Verifies the U06 seed and the
 * taxonomy repository round-trips.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { eq, getDb, categories } from "@servyn/db";
import { createCatalogRepository, createCatalogService } from "./index";

const TEST_SLUG_PREFIX = "test-u06-";

describe("catalog taxonomy (DB integration)", () => {
  beforeAll(() => {
    if (!process.env["DATABASE_URL"]) {
      throw new Error("DATABASE_URL must be set to run DB integration tests");
    }
  });

  afterAll(async () => {
    const db = getDb();
    await db.delete(categories).where(eq(categories.slug, `${TEST_SLUG_PREFIX}child`));
    await db.delete(categories).where(eq(categories.slug, `${TEST_SLUG_PREFIX}parent`));
  });

  it("seeded the full initial catalogue", async () => {
    const repo = createCatalogRepository(getDb());
    const serviceRoots = (await repo.listCategories("service")).filter(
      (row) => row.parentId === null && (row.id as string).startsWith("cat_seed_"),
    );
    const productRows = (await repo.listCategories("product")).filter((row) =>
      (row.id as string).startsWith("cat_seed_"),
    );
    const childcare = await repo.findCategoryBySlug("childcare-family");
    expect(serviceRoots.length).toBeGreaterThanOrEqual(12);
    expect(productRows.length).toBeGreaterThanOrEqual(6);
    expect(childcare?.trustTier).toBe("enhanced");
    // every seeded root carries a tint and icon for the tile grid
    for (const root of serviceRoots) {
      expect(root.tint).not.toBeNull();
      expect(root.icon).not.toBeNull();
    }
  });

  it("seeded Manchester + service areas with PostGIS centers", async () => {
    const repo = createCatalogRepository(getDb());
    const locations = await repo.listLocations(true);
    const city = locations.find((loc) => loc.slug === "manchester");
    const areas = locations.filter((loc) => loc.kind === "area");
    expect(city).toBeDefined();
    expect(city?.center.lat).toBeCloseTo(53.4808, 3);
    expect(areas.length).toBeGreaterThanOrEqual(10);
    const hulme = areas.find((loc) => loc.slug === "hulme");
    expect(hulme?.parentSlug).toBe("manchester");

    const manchesterAreas = await repo.listAreas("manchester");
    expect(manchesterAreas.length).toBeGreaterThanOrEqual(10);
    expect(manchesterAreas.every((a) => a.parentSlug === "manchester")).toBe(true);
  });

  it("inserts, updates, and guards deletion of a category", async () => {
    const repo = createCatalogRepository(getDb());
    const service = createCatalogService(repo);
    const parent = await service.createCategory({
      name: "U06 Test Parent",
      slug: `${TEST_SLUG_PREFIX}parent`,
      kind: "service",
    });
    expect(parent.ok).toBe(true);
    const child = await service.createCategory({
      name: "U06 Test Child",
      slug: `${TEST_SLUG_PREFIX}child`,
      kind: "service",
      parentId: parent.ok ? parent.value.id : null,
    });
    expect(child.ok).toBe(true);

    // duplicate slug rejected
    const dup = await service.createCategory({
      name: "U06 Test Parent",
      kind: "service",
    });
    expect(dup.ok).toBe(false);

    // cycle guard: parent under its own child
    const cycle = await service.updateCategory(parent.ok ? parent.value.id : "", {
      parentId: child.ok ? child.value.id : null,
    });
    expect(cycle.ok).toBe(false);

    // child has children → delete refused
    const deleteParent = await service.deleteCategory(parent.ok ? parent.value.id : "");
    expect(deleteParent.ok).toBe(false);

    // child is unreferenced → delete succeeds, then parent
    const deleteChild = await service.deleteCategory(child.ok ? child.value.id : "");
    expect(deleteChild.ok).toBe(true);
    const deleteParentAgain = await service.deleteCategory(parent.ok ? parent.value.id : "");
    expect(deleteParentAgain.ok).toBe(true);
  });

  it("resolves area coordinates by slug and name", async () => {
    const repo = createCatalogRepository(getDb());
    const bySlug = await repo.findLocationBySlug("chorlton");
    const byName = await repo.findLocationByName("Chorlton");
    expect(bySlug?.slug).toBe("chorlton");
    expect(byName?.slug).toBe("chorlton");
    expect(bySlug?.center.lat).toBeCloseTo(53.4408, 3);
  });
});
