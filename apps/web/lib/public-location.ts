/**
 * Public listings must never expose a vendor's street address or exact
 * coordinates before a booking is confirmed. Coordinates are coarsened to
 * 2 decimal places (~1.1 km) and the street address is withheld.
 */
const PUBLIC_COORD_DECIMALS = 2;

export function coarsenCoordinate(value: number | null | undefined): number | undefined {
  if (typeof value !== "number" || !Number.isFinite(value)) return undefined;
  const factor = 10 ** PUBLIC_COORD_DECIMALS;
  return Math.round(value * factor) / factor;
}

export function toPublicLocation(row: { lat?: number | null; lng?: number | null }): {
  lat: number | undefined;
  lng: number | undefined;
} {
  return { lat: coarsenCoordinate(row.lat), lng: coarsenCoordinate(row.lng) };
}
