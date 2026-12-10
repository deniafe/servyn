import { cache } from "react";
import { getDb } from "@servyn/db";
import { createCatalogRepository, createCatalogService, areaNames } from "@servyn/domain-catalog";
import type { CategoryNodeDto } from "@servyn/shared";

export type { CategoryNodeDto } from "@servyn/shared";

/** ServiceCategoryMeta mirrors the shape the /services directory consumes. */
export interface ServiceCategoryMeta {
  slug: string;
  label: string;
}

function repo() {
  return createCatalogRepository(getDb());
}

/** Full category tree for a kind (or both), cached per request. */
export const getCategoryTree = cache(
  async (kind?: "service" | "product"): Promise<CategoryNodeDto[]> => {
    const service = createCatalogService(repo());
    return service.categoryTree(kind);
  },
);

/** Top-level active service categories (flat) for the directory filter rail. */
export const getActiveServiceCategories = cache(
  async (): Promise<ReadonlyArray<ServiceCategoryMeta>> => {
    const rows = (await getCategoryTree("service")).filter((node) => node.active);
    return rows.map((node) => ({ slug: node.slug, label: node.name }));
  },
);

/** Active product categories (children of african-market) for /market. */
export const getMarketCategories = cache(async (): Promise<ReadonlyArray<ServiceCategoryMeta>> => {
  const tree = await getCategoryTree("product");
  const root = tree.find((node) => node.slug === "african-market");
  const children = root ? root.children.filter((node) => node.active) : [];
  return children.map((node) => ({ slug: node.slug, label: node.name }));
});

/** Active service-area display names (locations table), ordered. */
export const getServiceAreas = cache(async (): Promise<ReadonlyArray<string>> => {
  return areaNames(await repo().listLocations(true));
});

/** All active categories (both kinds) for the /categories index page. */
export const getCategoryIndex = cache(
  async (): Promise<{ services: CategoryNodeDto[]; market: CategoryNodeDto | null }> => {
    const [servicesTree, productTree] = await Promise.all([
      getCategoryTree("service"),
      getCategoryTree("product"),
    ]);
    return {
      services: servicesTree.filter((node) => node.active),
      market: productTree.find((node) => node.slug === "african-market" && node.active) ?? null,
    };
  },
);
