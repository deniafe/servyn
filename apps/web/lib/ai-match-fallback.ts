export interface ParsedNaturalLanguageQuery {
  keywords: string[];
  maxPriceMinor?: number;
  locationQuery?: string;
}

const STOP_WORDS = new Set([
  "a",
  "an",
  "the",
  "and",
  "or",
  "for",
  "with",
  "in",
  "near",
  "around",
  "at",
  "by",
  "on",
  "to",
  "of",
  "this",
  "next",
  "weekend",
  "today",
  "tomorrow",
  "morning",
  "afternoon",
  "evening",
  "night",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
  "under",
  "below",
  "max",
  "less",
  "than",
  "up",
  "looking",
  "need",
  "want",
  "find",
  "book",
  "someone",
  "local",
  "available",
  "please",
]);

const KNOWN_UK_AREAS = [
  "greater manchester",
  "manchester",
  "salford",
  "hulme",
  "moss side",
  "chorlton",
  "cheetham hill",
  "didsbury",
  "fallowfield",
  "levenshulme",
  "rusholme",
  "withington",
  "old trafford",
  "trafford",
  "stockport",
  "bolton",
  "oldham",
  "rochdale",
  "bury",
  "wigan",
  "london",
  "birmingham",
  "leeds",
  "liverpool",
  "sheffield",
  "bristol",
];

/**
 * Extracts structured filters (price ceiling, location hint, and meaningful
 * service keywords) from a conversational AI Match prompt so the classic
 * Postgres fallback returns relevant listings instead of 0 rows.
 */
export function parseNaturalLanguageSearchQuery(raw: string): ParsedNaturalLanguageQuery {
  const normalized = raw.toLowerCase().trim();

  // Extract price ceiling (e.g. "under £80", "below 50", "max £100")
  let maxPriceMinor: number | undefined;
  const priceMatch = normalized.match(/(?:under|below|max|less\s+than|up\s+to)\s*£?\s*(\d+(?:\.\d{1,2})?)/i)
    ?? normalized.match(/£\s*(\d+(?:\.\d{1,2})?)/);
  if (priceMatch?.[1]) {
    const pounds = Number.parseFloat(priceMatch[1]);
    if (Number.isFinite(pounds) && pounds > 0) {
      maxPriceMinor = Math.round(pounds * 100);
    }
  }

  // Extract UK postcode or known area name
  let locationQuery: string | undefined;
  const postcodeMatch = normalized.match(/\b([a-z]{1,2}\d[a-z\d]?\s*\d[a-z]{2})\b/i);
  if (postcodeMatch?.[1]) {
    locationQuery = postcodeMatch[1].toUpperCase();
  } else {
    for (const area of KNOWN_UK_AREAS) {
      if (normalized.includes(area)) {
        locationQuery = area;
        break;
      }
    }
  }

  // Strip price expressions, location phrase, and punctuation
  let cleaned = normalized
    .replace(/(?:under|below|max|less\s+than|up\s+to)\s*£?\s*\d+(?:\.\d{1,2})?/gi, " ")
    .replace(/£\s*\d+(?:\.\d{1,2})?/gi, " ");
  if (locationQuery) {
    cleaned = cleaned.replace(locationQuery.toLowerCase(), " ");
  }

  const tokens = cleaned
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t) && !/^\d+$/.test(t));

  const keywords = Array.from(new Set(tokens));

  return {
    keywords,
    ...(maxPriceMinor !== undefined ? { maxPriceMinor } : {}),
    ...(locationQuery ? { locationQuery } : {}),
  };
}
