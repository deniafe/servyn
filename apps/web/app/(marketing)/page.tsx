import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { CircleCheck, MapPin, ShieldCheck } from "lucide-react";
import { AfricanMarketSection } from "@/components/home/AfricanMarketSection";
import { CategorySection } from "@/components/home/CategorySection";
import { CommunityFavouritesSection } from "@/components/home/CommunityFavouritesSection";
import { ForProvidersSection } from "@/components/home/ForProvidersSection";
import { HeroRevealItem } from "@/components/home/HeroReveal";
import { HeroSearch } from "@/components/home/HeroSearch";
import { HeroStudioStage } from "@/components/home/HeroStudioStage";
import { HowItWorksSection } from "@/components/home/HowItWorksSection";
import { ProtectedPaymentSection } from "@/components/home/ProtectedPaymentSection";
import { SiteFooter } from "@/components/home/SiteFooter";
import { SiteHeader } from "@/components/home/SiteHeader";
import { HomeDataSectionsSkeleton } from "@/components/ui/skeleton";
import { JsonLdScript } from "@/components/seo/JsonLdScript";
import { buildWebSiteSchema, buildOrganizationSchema } from "@/lib/seo/json-ld";
import { buildMetadata, SITE_URL } from "@/lib/seo/metadata";
import { getCategoryCounts, getFeaturedProviders } from "@/lib/data/services";
import { getFeaturedMarketProducts, getMarketProductCount } from "@/lib/data/market";
import { getDb } from "@servyn/db";
import { createFavouritesRepository } from "@servyn/domain-booking";
import { asUserId } from "@servyn/core";

export const metadata: Metadata = buildMetadata({
  title: "Servyn — Find your people. Book your services. Shop your culture.",
  description:
    "UK-focused Afro-Caribbean marketplace to discover and book trusted local services, shop African products, and build lasting relationships with verified providers. Live in Manchester.",
  canonical: SITE_URL,
  ogType: "website",
});

async function HomeCatalogueSections() {
  // Opt into request-time streaming so the hero shell paints immediately while
  // curated service & market data resolves from the async data layer.
  await connection();
  const [categoryCounts, featuredProviders, featuredProducts, marketProductCount] =
    await Promise.all([
      getCategoryCounts(),
      getFeaturedProviders(),
      getFeaturedMarketProducts(),
      getMarketProductCount(),
    ]);

  // U18: pre-fetch saved vendor IDs for the signed-in user so the community
  // section hearts are hydrated server-side. Guests get an empty set.
  let initialSavedIds: string[] = [];
  try {
    const session = await auth();
    if (session.userId) {
      const db = getDb();
      const favRepo = createFavouritesRepository(db);
      const items = await favRepo.listFavourites(asUserId(session.userId));
      initialSavedIds = items.map((item) => item.vendorId);
    }
  } catch {
    // Degrade gracefully — hearts start unsaved for guests
  }

  return (
    <>
      <CategorySection categoryCounts={categoryCounts} marketProductCount={marketProductCount} />
      <CommunityFavouritesSection providers={featuredProviders} initialSavedIds={initialSavedIds} />
      <AfricanMarketSection products={featuredProducts} />
    </>
  );
}

export default function Home() {
  return (
    <div id="top" className="flex min-h-screen flex-col bg-cream text-ink">
      <SiteHeader />
      <JsonLdScript schema={[buildWebSiteSchema(SITE_URL), buildOrganizationSchema(SITE_URL)]} />

      <main className="flex flex-1 flex-col pt-[var(--sv-hdr-h)]">
        <section
          aria-label="Welcome"
          className="hero-surface relative flex min-h-[calc(100svh-var(--sv-hdr-h))] items-center text-cream"
        >
          <div className="mx-auto grid w-full max-w-[1240px] grid-cols-1 items-center gap-10 px-6 pt-8 pb-36 lg:grid-cols-[1.08fr_0.92fr] lg:gap-12 lg:px-8 lg:py-10">
            <div className="flex flex-col items-start">
              <HeroRevealItem delay={0.02} y={10}>
                <p className="mb-4 text-[13px] font-normal text-cream-60">Greater Manchester</p>
              </HeroRevealItem>

              <HeroRevealItem delay={0.06} y={16} blur>
                <h1 className="mb-5 max-w-[18ch] font-serif [font-optical-sizing:auto] [font-variation-settings:'WONK'_0] text-[clamp(2.25rem,4.4vw,3.75rem)] leading-[1.06] font-medium tracking-[-0.025em] text-cream">
                  Book trusted <span className="whitespace-nowrap">Afro-Caribbean</span> services
                  across Manchester
                </h1>
              </HeroRevealItem>

              <HeroRevealItem delay={0.12} y={14}>
                <p className="mb-8 max-w-[48ch] text-[16px] leading-[1.6] font-normal text-cream-75">
                  Hair, barbering, catering, childcare, tailoring and home services from verified
                  local providers — plus an African market for pantry staples, fabrics and craft.
                </p>
              </HeroRevealItem>

              <HeroRevealItem delay={0.18} y={14} scale={0.985} className="w-full">
                <HeroSearch />
              </HeroRevealItem>

              <HeroRevealItem delay={0.24} y={12}>
                <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 text-[13px] font-normal text-cream-60">
                  <span className="inline-flex items-center gap-2">
                    <ShieldCheck
                      className="size-4 shrink-0 text-cream-60"
                      strokeWidth={1.5}
                      aria-hidden="true"
                    />
                    Protected payments until completion
                  </span>
                  <span className="inline-flex items-center gap-2">
                    <CircleCheck
                      className="size-4 shrink-0 text-cream-60"
                      strokeWidth={1.5}
                      aria-hidden="true"
                    />
                    ID-verified providers
                  </span>
                  <span className="inline-flex items-center gap-2">
                    <MapPin
                      className="size-4 shrink-0 text-cream-60"
                      strokeWidth={1.5}
                      aria-hidden="true"
                    />
                    <span>
                      <span className="tabular-nums">10</span> Manchester areas
                    </span>
                  </span>
                </div>
              </HeroRevealItem>
            </div>

            <div className="mx-auto w-full max-w-[420px] lg:mx-0 lg:ml-auto xl:max-w-[440px]">
              <HeroRevealItem delay={0.12} y={18} scale={0.97}>
                <HeroStudioStage />
              </HeroRevealItem>
            </div>
          </div>
        </section>

        <Suspense fallback={<HomeDataSectionsSkeleton />}>
          <HomeCatalogueSections />
        </Suspense>
        <ProtectedPaymentSection />
        <HowItWorksSection />
        <ForProvidersSection />
      </main>

      <SiteFooter />
    </div>
  );
}
