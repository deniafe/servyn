import type { Metadata } from "next";

function isLocalhostUrl(rawUrl: string): boolean {
  try {
    const { hostname } = new URL(rawUrl);
    return hostname === "localhost" || hostname === "127.0.0.1";
  } catch {
    return false;
  }
}

function normalizeOrigin(rawUrl: string | undefined): string | null {
  const trimmed = rawUrl?.trim();
  if (!trimmed) return null;
  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  return withProtocol.replace(/\/+$/, "");
}

export function resolveSiteUrl(requestOrigin?: string): string {
  const isProdRuntime =
    process.env.VERCEL === "1" || process.env.NODE_ENV === "production";

  const envUrl = normalizeOrigin(process.env.NEXT_PUBLIC_APP_URL);
  if (envUrl && (!isProdRuntime || !isLocalhostUrl(envUrl))) {
    return envUrl;
  }

  const reqOrigin = normalizeOrigin(requestOrigin);
  if (reqOrigin && (!isProdRuntime || !isLocalhostUrl(reqOrigin))) {
    return reqOrigin;
  }

  const vercelProd = normalizeOrigin(process.env.VERCEL_PROJECT_PRODUCTION_URL);
  if (vercelProd && !isLocalhostUrl(vercelProd)) {
    return vercelProd;
  }

  const vercelUrl = normalizeOrigin(process.env.VERCEL_URL);
  if (vercelUrl && !isLocalhostUrl(vercelUrl)) {
    return vercelUrl;
  }

  return "https://servyn.net";
}

const SITE_URL = resolveSiteUrl();
const DEFAULT_OG_IMAGE = `${SITE_URL}/og-default.png`;

export interface BuildMetadataOptions {
  title: string;
  description: string;
  canonical: string;
  ogType?: "website" | "article";
  ogImage?: string;
  publishedTime?: string;
  noindex?: boolean;
}

export function buildMetadata(opts: BuildMetadataOptions): Metadata {
  const {
    title,
    description,
    canonical,
    ogType = "website",
    ogImage = DEFAULT_OG_IMAGE,
    publishedTime,
    noindex = false,
  } = opts;

  const metadata: Metadata = {
    title,
    description,
    alternates: {
      canonical,
    },
    openGraph: {
      type: ogType,
      url: canonical,
      title,
      description,
      images: [{ url: ogImage, width: 1200, height: 630, alt: title }],
      locale: "en_GB",
      siteName: "Servyn",
      ...(ogType === "article" && publishedTime ? { publishedTime } : {}),
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [ogImage],
    },
  };

  if (noindex) {
    metadata.robots = { index: false, follow: false };
  }

  return metadata;
}

export { SITE_URL };
