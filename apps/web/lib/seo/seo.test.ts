import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  buildArticleSchema,
  buildBreadcrumbSchema,
  buildFaqSchema,
  buildItemListSchema,
  buildLocalBusinessSchema,
  buildOrganizationSchema,
  buildProductSchema,
  buildServiceSchema,
  buildWebSiteSchema,
} from "./json-ld";
import { buildMetadata, SITE_URL } from "./metadata";
import { serializeJsonLd } from "../../components/seo/JsonLdScript";

describe("buildMetadata", () => {
  it("builds canonical, openGraph, and twitter metadata with default OG image", () => {
    const meta = buildMetadata({
      title: "Test Title — Servyn",
      description: "Test description.",
      canonical: `${SITE_URL}/services`,
    });

    expect(meta.title).toBe("Test Title — Servyn");
    expect(meta.description).toBe("Test description.");
    expect(meta.alternates?.canonical).toBe(`${SITE_URL}/services`);
    expect(meta.openGraph).toMatchObject({
      type: "website",
      url: `${SITE_URL}/services`,
      title: "Test Title — Servyn",
      locale: "en_GB",
      siteName: "Servyn",
    });
    expect(meta.twitter).toMatchObject({
      card: "summary_large_image",
      title: "Test Title — Servyn",
    });
    expect(meta.robots).toBeUndefined();
  });

  it("sets robots noindex when noindex is true and supports article publishedTime", () => {
    const meta = buildMetadata({
      title: "Guide — Servyn",
      description: "Guide desc",
      canonical: `${SITE_URL}/guides/test`,
      ogType: "article",
      publishedTime: "2026-12-15",
      noindex: true,
    });

    expect(meta.robots).toEqual({ index: false, follow: false });
    expect(meta.openGraph).toMatchObject({
      type: "article",
      publishedTime: "2026-12-15",
    });
  });
});

describe("JSON-LD builders", () => {
  const vendorInput = {
    name: "Mama Efe's Kitchen",
    description: "Nigerian & Ghanaian catering across Manchester",
    url: `${SITE_URL}/services/mama-efes-kitchen`,
    areaServed: "Didsbury & Greater Manchester",
    priceRange: "From £45",
    reviewCount: 4,
    ratingValue: 4.9,
    category: "Catering & Food",
  };

  it("omits AggregateRating when reviewCount < 5", () => {
    const schema = buildLocalBusinessSchema(vendorInput);
    expect(schema).toMatchObject({ "@type": "LocalBusiness" });
    expect(schema).not.toHaveProperty("aggregateRating");
  });

  it("includes AggregateRating when reviewCount >= 5", () => {
    const schema = buildLocalBusinessSchema({ ...vendorInput, reviewCount: 12 });
    expect(schema).toMatchObject({
      "@type": "LocalBusiness",
      aggregateRating: {
        "@type": "AggregateRating",
        ratingValue: "4.9",
        reviewCount: 12,
        bestRating: "5",
        worstRating: "1",
      },
    });
  });

  it("builds WebSite, Organization, Service, Product, BreadcrumbList, FAQPage, Article, and ItemList schemas", () => {
    expect(buildWebSiteSchema(SITE_URL)).toMatchObject({ "@type": "WebSite" });
    expect(buildOrganizationSchema(SITE_URL)).toMatchObject({ "@type": "Organization" });

    const serviceSchema = buildServiceSchema(vendorInput, {
      name: "Event Jollof Catering",
      description: "Party trays for 30 guests",
      price: 180,
    });
    expect(serviceSchema).toMatchObject({
      "@type": "Service",
      offers: {
        "@type": "Offer",
        price: "180.00",
        priceCurrency: "GBP",
      },
    });

    const product = buildProductSchema({
      name: "Raw Shea Butter",
      description: "Unrefined Ghanaian shea butter",
      url: `${SITE_URL}/market/shea`,
      seller: "Nana's Naturals",
      retailPrice: 12.5,
      currency: "GBP",
      availability: "InStock",
      images: ["https://cdn.example.com/shea-1.jpg"],
      reviewCount: 12,
      ratingValue: 4.8,
    });
    expect(product).toMatchObject({
      "@type": "Product",
      image: ["https://cdn.example.com/shea-1.jpg"],
      aggregateRating: {
        "@type": "AggregateRating",
        ratingValue: "4.8",
        reviewCount: 12,
      },
      offers: {
        price: "12.50",
        availability: "https://schema.org/InStock",
      },
    });
    expect(
      buildProductSchema({
        name: "Raw Shea Butter",
        description: "Unrefined Ghanaian shea butter",
        url: `${SITE_URL}/market/shea`,
        seller: "Nana's Naturals",
        retailPrice: 12.5,
        currency: "GBP",
        availability: "OutOfStock",
        images: [],
        reviewCount: 2,
        ratingValue: 4.8,
      }),
    ).not.toHaveProperty("aggregateRating");

    expect(
      buildBreadcrumbSchema([
        { name: "Home", url: SITE_URL },
        { name: "Services", url: `${SITE_URL}/services` },
      ]),
    ).toMatchObject({
      "@type": "BreadcrumbList",
      itemListElement: [expect.any(Object), expect.any(Object)],
    });

    expect(buildFaqSchema([{ question: "Q1?", answer: "A1." }])).toMatchObject({
      "@type": "FAQPage",
      mainEntity: [expect.any(Object)],
    });

    expect(
      buildArticleSchema({
        headline: "Guide",
        description: "Desc",
        url: `${SITE_URL}/guides/test`,
        datePublished: "2026-12-15",
        publisherName: "Servyn Ltd",
        publisherUrl: SITE_URL,
      }),
    ).toMatchObject({ "@type": "Article" });

    expect(
      buildItemListSchema([{ name: "Item 1", url: `${SITE_URL}/services/one`, position: 1 }]),
    ).toMatchObject({
      "@type": "ItemList",
      itemListElement: [expect.any(Object)],
    });
  });

  it("escapes < characters in serializeJsonLd to prevent script breakout", () => {
    const serialized = serializeJsonLd({ name: "</script><script>alert(1)</script>" });
    expect(serialized).not.toContain("</script>");
    expect(serialized).toContain("\\u003c/script>");
  });
});
