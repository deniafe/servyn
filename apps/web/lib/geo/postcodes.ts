import "server-only";
import { z } from "zod";
import { createLogger } from "@servyn/observability";

const logger = createLogger({ service: "web", module: "geo.postcodes" });

/** Matches standard UK postcode formats (e.g. M14 5FP, SW1A 2AA, EC1A 1BB). */
const POSTCODE_RE = /^[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}$/i;

const PostcodesIoResponseSchema = z.object({
  status: z.number(),
  result: z
    .object({
      latitude: z.number(),
      longitude: z.number(),
    })
    .nullable()
    .optional(),
});

/**
 * Resolves a UK postcode to { lat, lng } via postcodes.io.
 *
 * Returns null on:
 * - Invalid postcode format (no network call made)
 * - 404 / non-200 response from postcodes.io
 * - Network timeout (3 seconds)
 * - Any unexpected error
 *
 * Callers must proceed without a geo filter when null is returned.
 * Response is cached by Next.js fetch cache for 24 h (86 400 s).
 */
export async function resolvePostcode(raw: string): Promise<{ lat: number; lng: number } | null> {
  const normalised = raw.trim().toUpperCase().replace(/\s+/g, " ");

  if (!POSTCODE_RE.test(normalised)) {
    return null;
  }

  // Compact form for the API URL (no space)
  const compact = normalised.replace(/\s/g, "");

  const controller = new AbortController();
  const timeout = setTimeout(() => {
    controller.abort();
  }, 3_000);

  try {
    const res = await fetch(`https://api.postcodes.io/postcodes/${encodeURIComponent(compact)}`, {
      signal: controller.signal,
      // Next.js fetch cache: revalidate after 24 hours.
      // This avoids hammering postcodes.io for identical lookups.
      next: { revalidate: 86_400 },
    });

    if (!res.ok) {
      return null;
    }

    const parsed = PostcodesIoResponseSchema.safeParse(await res.json());

    if (!parsed.success || parsed.data.status !== 200 || !parsed.data.result) {
      return null;
    }

    return {
      lat: parsed.data.result.latitude,
      lng: parsed.data.result.longitude,
    };
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      logger.warn("postcodes.io request timed out", { postcode: compact });
    } else {
      logger.warn("postcodes.io resolution failed", {
        err: err instanceof Error ? err.message : String(err),
        postcode: compact,
      });
    }
    return null;
  } finally {
    clearTimeout(timeout);
  }
}
