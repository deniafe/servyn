import "server-only";
import { z } from "zod";

export interface SearchConsoleMetrics {
  indexedPages: number | null; // null = not available via API (requires Indexing API)
  impressions: number;
  clicks: number;
  ctr: number; // 0–100
  avgPosition: number;
  topQueries: Array<{
    query: string;
    impressions: number;
    clicks: number;
    ctr: number;
    position: number;
  }>;
}

const ServiceAccountSchema = z.object({
  client_email: z.string().min(1),
  private_key: z.string().min(1),
  token_uri: z.string().optional(),
});

const GscRowSchema = z.object({
  keys: z.array(z.string()).optional(),
  impressions: z.number().optional(),
  clicks: z.number().optional(),
  ctr: z.number().optional(),
  position: z.number().optional(),
});

const GscResponseSchema = z.object({
  rows: z.array(GscRowSchema).optional(),
  responseAggregationType: z.string().optional(),
});

const TokenResponseSchema = z.object({
  access_token: z.string().optional(),
});

function getConfig(): {
  keyJson: string;
  siteUrl: string;
} | null {
  const keyBase64 = process.env["GOOGLE_SEARCH_CONSOLE_KEY"]?.trim();
  const siteUrl = process.env["GOOGLE_SEARCH_CONSOLE_SITE_URL"]?.trim();
  if (!keyBase64 || !siteUrl) return null;
  try {
    const keyJson = Buffer.from(keyBase64, "base64").toString("utf8");
    return { keyJson, siteUrl };
  } catch {
    return null;
  }
}

function rangeStartDate(rangeDays: number): string {
  const d = new Date(Date.now() - rangeDays * 86_400_000);
  return d.toISOString().split("T")[0] ?? "";
}

function todayString(): string {
  return new Date().toISOString().split("T")[0] ?? "";
}

/**
 * Fetches Google Search Console performance metrics.
 * Returns `null` when env vars are absent or the service account call fails.
 *
 * Uses the REST API directly to avoid adding the full `googleapis` package.
 * Auth: JWT service account → short-lived access token → Search Console API.
 */
export async function fetchSearchConsoleMetrics(
  rangeDays: number,
): Promise<SearchConsoleMetrics | null> {
  const config = getConfig();
  if (!config) return null;

  try {
    // Parse service account JSON
    const parsedSa = ServiceAccountSchema.safeParse(JSON.parse(config.keyJson));
    if (!parsedSa.success) return null;
    const sa = parsedSa.data;

    // Build JWT for Google OAuth2
    const accessToken = await getGoogleAccessToken(sa.client_email, sa.private_key);
    if (!accessToken) return null;

    const startDate = rangeStartDate(rangeDays);
    const endDate = todayString();

    // Fetch aggregate + top queries in parallel
    const [aggregateResp, queriesResp] = await Promise.all([
      fetch(
        `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(config.siteUrl)}/searchAnalytics/query`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${accessToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            startDate,
            endDate,
            dimensions: [],
            rowLimit: 1,
          }),
          next: { revalidate: 300 },
        },
      ),
      fetch(
        `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(config.siteUrl)}/searchAnalytics/query`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${accessToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            startDate,
            endDate,
            dimensions: ["query"],
            rowLimit: 10,
            orderBy: [{ fieldName: "impressions", sortOrder: "DESCENDING" }],
          }),
          next: { revalidate: 300 },
        },
      ),
    ]);

    if (!aggregateResp.ok || !queriesResp.ok) return null;

    const parsedAgg = GscResponseSchema.safeParse(await aggregateResp.json());
    const parsedQueries = GscResponseSchema.safeParse(await queriesResp.json());
    if (!parsedAgg.success || !parsedQueries.success) return null;

    const aggregate = parsedAgg.data;
    const queries = parsedQueries.data;

    const agg = aggregate.rows?.[0];
    const impressions = agg?.impressions ?? 0;
    const clicks = agg?.clicks ?? 0;
    const ctr = impressions > 0 ? Math.round((clicks / impressions) * 10000) / 100 : 0;
    const avgPosition = Math.round((agg?.position ?? 0) * 10) / 10;

    const topQueries = (queries.rows ?? []).map((row) => {
      const q = row.keys?.[0] ?? "";
      const rowImpressions = row.impressions ?? 0;
      const rowClicks = row.clicks ?? 0;
      return {
        query: q,
        impressions: rowImpressions,
        clicks: rowClicks,
        ctr: rowImpressions > 0 ? Math.round((rowClicks / rowImpressions) * 10000) / 100 : 0,
        position: Math.round((row.position ?? 0) * 10) / 10,
      };
    });

    return {
      indexedPages: null, // Requires Index Status API — not available via searchAnalytics
      impressions,
      clicks,
      ctr,
      avgPosition,
      topQueries,
    };
  } catch {
    return null;
  }
}

// ── JWT / access token helpers ────────────────────────────────────────────────

async function getGoogleAccessToken(
  clientEmail: string,
  privateKey: string,
): Promise<string | null> {
  try {
    const now = Math.floor(Date.now() / 1000);
    const header = { alg: "RS256", typ: "JWT" };
    const payload = {
      iss: clientEmail,
      scope: "https://www.googleapis.com/auth/webmasters.readonly",
      aud: "https://oauth2.googleapis.com/token",
      exp: now + 3600,
      iat: now,
    };

    const toB64 = (obj: unknown) =>
      Buffer.from(JSON.stringify(obj)).toString("base64url");

    const signingInput = `${toB64(header)}.${toB64(payload)}`;

    // Import private key and sign
    const keyData = privateKey
      .replace(/-----BEGIN PRIVATE KEY-----/, "")
      .replace(/-----END PRIVATE KEY-----/, "")
      .replace(/\s/g, "");

    const rawKey = Uint8Array.from(Buffer.from(keyData, "base64"));
    const cryptoKey = await crypto.subtle.importKey(
      "pkcs8",
      rawKey,
      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
      false,
      ["sign"],
    );

    const signature = await crypto.subtle.sign(
      "RSASSA-PKCS1-v1_5",
      cryptoKey,
      new TextEncoder().encode(signingInput),
    );

    const jwt = `${signingInput}.${Buffer.from(signature).toString("base64url")}`;

    // Exchange JWT for access token
    const tokenResp = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion: jwt,
      }),
      next: { revalidate: 3500 },
    });

    if (!tokenResp.ok) return null;
    const parsedToken = TokenResponseSchema.safeParse(await tokenResp.json());
    return parsedToken.success ? (parsedToken.data.access_token ?? null) : null;
  } catch {
    return null;
  }
}
