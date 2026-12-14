import { cache } from "react";
import { money } from "@servyn/core";
import { computeFee } from "@servyn/domain-payments";
import {
  ALL_SERVICE_PROVIDERS,
  SERVICE_PROVIDERS,
  type ServiceCategoryMeta,
  type ServiceProvider,
} from "@/lib/mock-services";
import { getActiveServiceCategories, getServiceAreas as fetchDbAreas } from "@/lib/data/taxonomy";
import { getFeeConfig } from "@/lib/fee-config";
import { simulateLatency } from "@/lib/data/simulate";

function withAllInStartingPrice(provider: ServiceProvider): ServiceProvider {
  const baseMinor = Math.round(provider.startingPrice * 100);
  const allInMinor = computeFee(money(baseMinor), getFeeConfig()).customerTotal.amountMinor;
  return {
    ...provider,
    startingPrice: Number((allInMinor / 100).toFixed(2)),
  };
}

export type {
  ProviderAvailabilityDay,
  ProviderReview,
  ProviderServiceOffering,
  RatingBreakdown,
  ServiceCategoryMeta,
  ServiceCategorySlug,
  ServiceProvider,
} from "@/lib/mock-services";

/** Category count shape used by the homepage CategorySection. */
export interface CategoryCount {
  slug: string;
  providers: number;
}

/** Listing of every indexable service category, ordered for navigation (DB). */
export async function getServiceCategories(): Promise<ReadonlyArray<ServiceCategoryMeta>> {
  return getActiveServiceCategories();
}

/** Manchester service areas used by the area filter (DB `locations`). */
export async function getServiceAreas(): Promise<ReadonlyArray<string>> {
  return ["All Manchester", ...(await fetchDbAreas())];
}

/** Provider counts per top-level category (used by homepage CategorySection). */
export const getCategoryCounts = cache(async (): Promise<ReadonlyArray<CategoryCount>> => {
  await simulateLatency(80, 160);
  // Count providers per category from the mock data (swapped for real DB in U07).
  const counts: Record<string, number> = {};
  for (const provider of ALL_SERVICE_PROVIDERS) {
    if (provider.categorySlug) {
      counts[provider.categorySlug] = (counts[provider.categorySlug] ?? 0) + 1;
    }
  }
  return Object.entries(counts).map(([slug, providers]) => ({ slug, providers }));
});

/** All service providers shown in the directory. */
export const listServiceProviders = cache(async (): Promise<ReadonlyArray<ServiceProvider>> => {
  await simulateLatency(320, 620);
  return SERVICE_PROVIDERS.map(withAllInStartingPrice);
});

/** Curated "community favourites" surfaced on the homepage. */
export const getFeaturedProviders = cache(async (): Promise<ReadonlyArray<ServiceProvider>> => {
  await simulateLatency(300, 560);
  const featuredSlugs: ReadonlyArray<string> = [
    "amara-hair-beauty",
    "adunni-alterations",
    "zuri-glow-skin-studio",
    "kofis-kitchen",
  ];
  return featuredSlugs
    .map((slug) => ALL_SERVICE_PROVIDERS.find((provider) => provider.id === slug))
    .filter((provider): provider is ServiceProvider => Boolean(provider))
    .map(withAllInStartingPrice);
});

/** A single provider by slug (indexed lookup). */
export const getServiceProviderBySlug = cache(
  async (slug: string, skipDelay = false): Promise<ServiceProvider | undefined> => {
    if (!skipDelay) {
      await simulateLatency(140, 300);
    }
    const found = ALL_SERVICE_PROVIDERS.find((provider) => provider.id === slug);
    return found ? withAllInStartingPrice(found) : undefined;
  },
);

/** Slugs for static pre-generation of the provider detail pages. */
export async function listAllServiceProviderSlugs(): Promise<{ slug: string }[]> {
  return ALL_SERVICE_PROVIDERS.map((provider) => ({ slug: provider.id }));
}
