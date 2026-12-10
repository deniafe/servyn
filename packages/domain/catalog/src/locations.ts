import type { CatalogRepository, Location } from "./repository";

/**
 * Resolve the coordinates for a service area, by slug or by display name
 * (legacy live-listing rows store names). Returns null when the area is
 * unknown, so callers can fall back to geocoding or reject the input.
 */
export async function resolveAreaCoords(
  repo: CatalogRepository,
  area: string,
): Promise<Location | null> {
  const bySlug = await repo.findLocationBySlug(slugifyArea(area));
  if (bySlug) return bySlug;
  return repo.findLocationByName(area);
}

function slugifyArea(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Area display names for filter rails, ordered; "All Manchester" is the city row. */
export function areaNames(locations: readonly Location[]): string[] {
  return locations
    .filter((loc) => loc.kind === "area" && loc.active)
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((loc) => loc.name);
}

/**
 * Find the closest active `area` location to a PostGIS `serviceAreaCenter`
 * (within ~0.05 deg²). Returns null when center is null or no areas match.
 */
export function findClosestArea(
  locations: readonly Location[],
  center: { lat: number; lng: number } | null,
): Location | null {
  if (!center) return null;
  let best: Location | null = null;
  let bestDistSq = 0.05;
  for (const loc of locations) {
    if (loc.kind !== "area" || !loc.active) continue;
    const dLat = loc.center.lat - center.lat;
    const dLng = loc.center.lng - center.lng;
    const distSq = dLat * dLat + dLng * dLng;
    if (distSq < bestDistSq) {
      bestDistSq = distSq;
      best = loc;
    }
  }
  return best;
}
