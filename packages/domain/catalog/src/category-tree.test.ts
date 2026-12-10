import { describe, it, expect } from "vitest";
import { buildCategoryTree, findSubtree, collectSubtreeSlugs, ancestorIds } from "./category-tree";
import { asCategoryId } from "@servyn/core";
import type { Category } from "./repository";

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
    sortOrder: 0,
    active: true,
    createdAt: new Date(),
    ...overrides,
    id: asCategoryId(overrides.id),
    parentId: overrides.parentId != null ? asCategoryId(overrides.parentId) : null,
    slug: overrides.slug,
  };
}

describe("buildCategoryTree", () => {
  it("nests children under their parents and orders by sortOrder then name", () => {
    const rows: Category[] = [
      cat({ id: "1", slug: "catering-food", name: "Catering", sortOrder: 2 }),
      cat({ id: "2", slug: "hair-beauty", name: "Hair", sortOrder: 1 }),
      cat({ id: "3", slug: "braids", name: "Braids", parentId: "2", sortOrder: 2 }),
      cat({ id: "4", slug: "natural-hair", name: "Natural Hair", parentId: "2", sortOrder: 1 }),
    ];
    const tree = buildCategoryTree(rows);
    expect(tree.map((n) => n.slug)).toEqual(["hair-beauty", "catering-food"]);
    const hair = tree[0]!;
    expect(hair.children.map((c) => c.slug)).toEqual(["natural-hair", "braids"]);
  });

  it("surfaces orphaned rows at the root instead of dropping them", () => {
    const rows: Category[] = [
      cat({ id: "1", slug: "orphan", name: "Orphan", parentId: "missing" }),
    ];
    const tree = buildCategoryTree(rows);
    expect(tree.map((n) => n.slug)).toEqual(["orphan"]);
  });
});

describe("findSubtree & collectSubtreeSlugs", () => {
  it("finds nested nodes and collects the whole subtree", () => {
    const rows: Category[] = [
      cat({ id: "1", slug: "hair", sortOrder: 1 }),
      cat({ id: "2", slug: "braids", parentId: "1", sortOrder: 1 }),
      cat({ id: "3", slug: "box-braids", parentId: "2", sortOrder: 1 }),
    ];
    const tree = buildCategoryTree(rows);
    const braids = findSubtree(tree, "braids");
    expect(braids?.slug).toBe("braids");
    expect(collectSubtreeSlugs(braids!)).toEqual(["braids", "box-braids"]);
    expect(findSubtree(tree, "nope")).toBeNull();
  });
});

describe("ancestorIds", () => {
  it("walks up the chain to the root", () => {
    const rows: Category[] = [
      cat({ id: "1", slug: "root" }),
      cat({ id: "2", slug: "mid", parentId: "1" }),
      cat({ id: "3", slug: "leaf", parentId: "2" }),
    ];
    expect(ancestorIds(rows, "3")).toEqual(["2", "1"]);
    expect(ancestorIds(rows, "1")).toEqual([]);
  });
});
