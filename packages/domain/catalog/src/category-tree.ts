import type { Category } from "./repository";
import type { CategoryNodeDto } from "@servyn/shared";
import type { CategoryId } from "@servyn/core";
import { createLogger } from "@servyn/observability";

const logger = createLogger({ service: "web", module: "domain.catalog" });

/**
 * Build a nested category tree from flat rows, ordered by sortOrder then
 * name at every level. Rows whose parent is missing (orphaned) surface at
 * the root of their kind's tree rather than being dropped, so an admin
 * mistake never silently hides a category from public surfaces.
 */
export function buildCategoryTree(rows: Category[]): CategoryNodeDto[] {
  const byId = new Map(rows.map((row) => [row.id, toNode(row)]));
  const roots: CategoryNodeDto[] = [];

  for (const row of rows) {
    const node = byId.get(row.id);
    if (!node) continue;
    if (row.parentId === null) {
      roots.push(node);
    } else if (!byId.has(row.parentId)) {
      logger.warn("orphan category surfaced at root", {
        categoryId: row.id,
        slug: row.slug,
        missingParentId: row.parentId,
      });
      roots.push(node);
    } else {
      byId.get(row.parentId)?.children.push(node);
    }
  }

  const sortNodes = (nodes: CategoryNodeDto[]): CategoryNodeDto[] => {
    nodes.sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
    for (const node of nodes) sortNodes(node.children);
    return nodes;
  };

  return sortNodes(roots);
}

function toNode(category: Category): CategoryNodeDto {
  return {
    id: category.id,
    parentId: category.parentId === null ? null : category.parentId,
    slug: category.slug,
    name: category.name,
    kind: category.kind,
    trustTier: category.trustTier,
    description: category.description,
    tint: category.tint,
    icon: category.icon as CategoryNodeDto["icon"],
    sortOrder: category.sortOrder,
    active: category.active,
    children: [],
  };
}

/** Find a node (and its subtree) by slug, searching depth-first. */
export function findSubtree(
  nodes: readonly CategoryNodeDto[],
  slug: string,
): CategoryNodeDto | null {
  for (const node of nodes) {
    if (node.slug === slug) return node;
    const found = findSubtree(node.children, slug);
    if (found) return found;
  }
  return null;
}

/** Flatten a tree back to slugs (a node and all its descendants). */
export function collectSubtreeSlugs(node: CategoryNodeDto): string[] {
  return [node.slug, ...node.children.flatMap((child) => collectSubtreeSlugs(child))];
}

/** Collect the ids of a category and all its ancestors (cycle detection input). */
export function ancestorIds(rows: readonly Category[], id: string): string[] {
  const byId = new Map(rows.map((row) => [row.id, row]));
  const ancestors: string[] = [];
  let current = byId.get(id as CategoryId);
  while (current && current.parentId !== null) {
    const parentId = current.parentId;
    if (ancestors.includes(parentId)) break; // defensive: corrupt data, not a cycle we made
    ancestors.push(parentId);
    current = byId.get(parentId);
  }
  return ancestors;
}
