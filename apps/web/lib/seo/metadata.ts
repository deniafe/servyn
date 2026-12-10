import type { Metadata } from "next";

const SITE_URL = process.env.NEXT_PUBLIC_APP_URL ?? "https://servyn.net";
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
