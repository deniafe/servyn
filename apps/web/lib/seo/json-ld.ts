import "server-only";
import type {
  Article,
  BreadcrumbList,
  FAQPage,
  ItemList,
  LocalBusiness,
  Organization,
  Product,
  Service,
  WebSite,
  WithContext,
} from "schema-dts";

export interface BreadcrumbItem {
  name: string;
  url: string;
}

export interface FaqItem {
  question: string;
  answer: string;
}

export interface VendorSchemaInput {
  name: string;
  description: string;
  url: string;
  areaServed: string;
  priceRange: string;
  reviewCount: number;
  ratingValue: number;
  category: string;
}

export interface ServiceSchemaInput {
  name: string;
  description: string;
  price: number;
  currency?: string;
}

export interface ProductSchemaInput {
  name: string;
  description: string;
  url: string;
  seller: string;
  retailPrice: number;
  currency: string;
  availability: "InStock" | "OutOfStock";
  /** U24: gallery image URLs emitted as schema.org `image`. */
  images?: string[];
  /** U24: eligible published review count — gates AggregateRating (≥5 required). */
  reviewCount?: number;
  /** U24: average rating (0–5) — only emitted with a sufficient reviewCount. */
  ratingValue?: number;
}

export interface ArticleSchemaInput {
  headline: string;
  description: string;
  url: string;
  datePublished: string;
  publisherName: string;
  publisherUrl: string;
}

export interface ItemListItem {
  name: string;
  url: string;
  position: number;
}

export function buildWebSiteSchema(siteUrl: string): WithContext<WebSite> {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "Servyn",
    url: siteUrl,
    description:
      "UK-focused Afro-Caribbean marketplace to discover and book trusted local services and shop African products. Live in Manchester.",
    potentialAction: {
      "@type": "SearchAction",
      target: {
        "@type": "EntryPoint",
        urlTemplate: `${siteUrl}/services?q={search_term_string}`,
      },
      // @ts-expect-error schema-dts doesn't expose query-input on SearchAction but it's valid schema.org
      "query-input": "required name=search_term_string",
    },
  };
}

export function buildOrganizationSchema(siteUrl: string): WithContext<Organization> {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: "Servyn Ltd",
    url: siteUrl,
    logo: `${siteUrl}/og-default.png`,
    description:
      "Servyn Ltd is a UK-focused Afro-Caribbean services and African products marketplace based in Manchester.",
    address: {
      "@type": "PostalAddress",
      addressCountry: "GB",
      addressLocality: "Manchester",
    },
    contactPoint: {
      "@type": "ContactPoint",
      contactType: "customer support",
      url: `${siteUrl}/contact`,
    },
  };
}

export function buildLocalBusinessSchema(vendor: VendorSchemaInput): WithContext<LocalBusiness> {
  const base: WithContext<LocalBusiness> = {
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    name: vendor.name,
    description: vendor.description,
    url: vendor.url,
    areaServed: vendor.areaServed,
    priceRange: vendor.priceRange,
    currenciesAccepted: "GBP",
    paymentAccepted: "Credit Card, Debit Card",
  };

  // Only include AggregateRating when there are enough eligible reviews
  if (vendor.reviewCount >= 5 && vendor.ratingValue > 0) {
    base.aggregateRating = {
      "@type": "AggregateRating",
      ratingValue: vendor.ratingValue.toFixed(1),
      reviewCount: vendor.reviewCount,
      bestRating: "5",
      worstRating: "1",
    };
  }

  return base;
}

export function buildServiceSchema(
  vendor: VendorSchemaInput,
  service: ServiceSchemaInput,
): WithContext<Service> {
  return {
    "@context": "https://schema.org",
    "@type": "Service",
    name: service.name,
    description: service.description,
    serviceType: vendor.category,
    areaServed: vendor.areaServed,
    provider: {
      "@type": "LocalBusiness",
      name: vendor.name,
      url: vendor.url,
    },
    offers: {
      "@type": "Offer",
      price: service.price.toFixed(2),
      priceCurrency: service.currency ?? "GBP",
      url: vendor.url,
    },
  };
}

export function buildProductSchema(product: ProductSchemaInput): WithContext<Product> {
  const schema: WithContext<Product> = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: product.description,
    url: product.url,
    ...(product.images && product.images.length > 0 ? { image: product.images } : {}),
    offers: {
      "@type": "Offer",
      price: product.retailPrice.toFixed(2),
      priceCurrency: product.currency,
      availability: `https://schema.org/${product.availability}`,
      url: product.url,
      seller: {
        "@type": "Organization",
        name: product.seller,
      },
    },
  };
  // Same invariant as vendors: AggregateRating only with enough eligible reviews.
  if ((product.reviewCount ?? 0) >= 5 && (product.ratingValue ?? 0) > 0) {
    schema.aggregateRating = {
      "@type": "AggregateRating",
      ratingValue: (product.ratingValue ?? 0).toFixed(1),
      reviewCount: product.reviewCount,
      bestRating: "5",
      worstRating: "1",
    };
  }
  return schema;
}

export function buildBreadcrumbSchema(items: BreadcrumbItem[]): WithContext<BreadcrumbList> {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: item.url,
    })),
  };
}

export function buildFaqSchema(faqs: FaqItem[]): WithContext<FAQPage> {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((faq) => ({
      "@type": "Question",
      name: faq.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: faq.answer,
      },
    })),
  };
}

export function buildArticleSchema(article: ArticleSchemaInput): WithContext<Article> {
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: article.headline,
    description: article.description,
    url: article.url,
    datePublished: article.datePublished,
    publisher: {
      "@type": "Organization",
      name: article.publisherName,
      url: article.publisherUrl,
    },
  };
}

export function buildItemListSchema(items: ItemListItem[]): WithContext<ItemList> {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    itemListElement: items.map((item) => ({
      "@type": "ListItem",
      position: item.position,
      name: item.name,
      url: item.url,
    })),
  };
}
