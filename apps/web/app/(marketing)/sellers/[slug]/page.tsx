import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import type { Metadata } from "next";
import Image from "next/image";
import { desc, eq, getDb, liveListings } from "@servyn/db";
import {
  createCatalogRepository,
  createVendorRepository,
} from "@servyn/domain-catalog";
import { SiteFooter } from "@/components/home/SiteFooter";
import { SiteHeader } from "@/components/home/SiteHeader";
import { JsonLdScript } from "@/components/seo/JsonLdScript";
import { MarketWorkspaceSkeleton } from "@/components/ui/skeleton";
import { createApiLogger } from "@/lib/api-guard";
import { formatPence } from "@/lib/format-pence";
import { buildBreadcrumbSchema, buildItemListSchema } from "@/lib/seo/json-ld";
import { buildMetadata, SITE_URL } from "@/lib/seo/metadata";

const logger = createApiLogger("sellers.storefront.page");

// ─── View model ───────────────────────────────────────────────────────────────

interface StorefrontProductCard {
  title: string;
  slug: string;
  categorySlug: string;
  categoryName: string;
  priceMinor: number;
  stock: number;
  image: string | null;
}

interface StorefrontPageData {
  storefrontName: string;
  slug: string;
  description: string;
  verificationStatus: "unverified" | "pending" | "verified" | "rejected";
  bannerImage: string | null;
  dispatchDays: number | null;
  deliveryNote: string | null;
  returnsPolicy: string | null;
  products: ReadonlyArray<StorefrontProductCard>;
}

// ─── Resolution: DB storefront → live-listings owner fallback ─────────────────

async function resolveDbStorefront(slug: string): Promise<StorefrontPageData | null> {
  try {
    const db = getDb();
    const bundle = await createVendorRepository(db).findSellerStorefrontBySlug(slug);
    if (!bundle) return null;
    const categories = await createCatalogRepository(db).listCategories("product");
    const categoryById = new Map(categories.map((c) => [c.id as string, c]));
    return {
      storefrontName: bundle.vendor.businessName,
      slug: bundle.vendor.slug,
      description: bundle.vendor.description ?? "",
      verificationStatus: bundle.vendor.verificationStatus,
      bannerImage: bundle.vendor.sellerStorefront.bannerImages[0]?.url ?? null,
      dispatchDays: bundle.vendor.sellerStorefront.dispatchDays,
      deliveryNote: bundle.vendor.sellerStorefront.deliveryNote,
      returnsPolicy: bundle.vendor.sellerStorefront.returnsPolicy,
      products: bundle.products.map((record) => {
        const category = categoryById.get(record.categoryId);
        return {
          title: record.title,
          slug: record.slug,
          categorySlug: category?.slug ?? "market",
          categoryName: category?.name ?? "African Market",
          priceMinor: record.price.amountMinor,
          stock: record.stock,
          image: record.images[0]?.url ?? null,
        };
      }),
    };
  } catch (err) {
    logger.warn("failed to resolve DB storefront", { slug, err: String(err) });
    return null;
  }
}

async function resolveLiveStorefront(slug: string): Promise<StorefrontPageData | null> {
  try {
    const db = getDb();
    const rows = await db
      .select()
      .from(liveListings)
      .where(eq(liveListings.kind, "product"))
      .orderBy(desc(liveListings.createdAt));
    const kebab = (value: string): string =>
      value
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 60) || "seller";
    const ownerRows = rows.filter((row) => kebab(row.ownerName) === slug);
    if (ownerRows.length === 0) return null;
    const categories = await createCatalogRepository(db).listCategories("product");
    const categoryById = new Map(categories.map((c) => [c.id as string, c]));
    const categoryByName = new Map(categories.map((c) => [c.name, c]));
    const owner = ownerRows[0]!;
    return {
      storefrontName: owner.ownerName,
      slug,
      description: `African products from ${owner.ownerName}, selling on the Servyn African Market.`,
      verificationStatus: "unverified",
      bannerImage: null,
      dispatchDays: null,
      deliveryNote: null,
      returnsPolicy: null,
      products: ownerRows.map((row) => {
        const category =
          (row.categoryId ? categoryById.get(row.categoryId) : undefined) ??
          categoryByName.get(row.category);
        return {
          title: row.title,
          slug: row.slug,
          categorySlug: category?.slug ?? "market",
          categoryName: category?.name ?? "African Market",
          priceMinor: row.priceMinor,
          stock: row.stock ?? 20,
          image: Array.isArray(row.photos) ? (row.photos[0] ?? null) : null,
        };
      }),
    };
  } catch (err) {
    logger.warn("failed to resolve live storefront", { slug, err: String(err) });
    return null;
  }
}

async function resolveStorefront(slug: string): Promise<StorefrontPageData | null> {
  return (await resolveDbStorefront(slug)) ?? (await resolveLiveStorefront(slug));
}

// ─── Metadata ─────────────────────────────────────────────────────────────────

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const data = await resolveStorefront(slug);
  if (!data) {
    return buildMetadata({
      title: "Seller — Servyn African Market",
      description: "Shop African products from Servyn sellers.",
      canonical: `${SITE_URL}/sellers/${slug}`,
      noindex: true,
    });
  }
  return buildMetadata({
    title: `${data.storefrontName} — African Market seller | Servyn`,
    description:
      data.description.length > 0
        ? data.description.slice(0, 155)
        : `Shop African products from ${data.storefrontName} on the Servyn African Market.`,
    canonical: `${SITE_URL}/sellers/${data.slug}`,
    ogImage:
      data.bannerImage && data.bannerImage.startsWith("https://")
        ? data.bannerImage
        : undefined,
  });
}

// ─── Page ─────────────────────────────────────────────────────────────────────

function stockPillClass(stock: number): string {
  if (stock > 5) return "bg-mint text-mint-d";
  if (stock > 0) return "bg-butter text-butter-d";
  return "bg-blush text-blush-d";
}

function stockLabel(stock: number): string {
  if (stock > 5) return "In stock";
  if (stock > 0) return `Only ${stock} left`;
  return "Out of stock";
}

async function StorefrontPageContent({ slug }: { slug: string }) {
  const data = await resolveStorefront(slug);
  if (!data) notFound();

  const breadcrumbSchema = buildBreadcrumbSchema([
    { name: "Home", url: SITE_URL },
    { name: "African Market", url: `${SITE_URL}/market` },
    { name: data.storefrontName, url: `${SITE_URL}/sellers/${data.slug}` },
  ]);
  const itemListSchema = buildItemListSchema(
    data.products.map((product, idx) => ({
      name: product.title,
      url: `${SITE_URL}/market/${product.categorySlug}/${product.slug}`,
      position: idx + 1,
    })),
  );

  return (
    <>
      <JsonLdScript schema={[breadcrumbSchema, itemListSchema]} />

      {/* Storefront hero: banner image when present, brand surface otherwise */}
      <section className={data.bannerImage ? "relative bg-leaf-950" : "bg-leaf-900"}>
        {data.bannerImage && (
          <Image
            src={data.bannerImage}
            alt={`${data.storefrontName} storefront banner`}
            fill
            unoptimized
            className="object-cover opacity-45"
          />
        )}
        <div className="relative mx-auto max-w-[var(--sv-wrap)] px-6 py-12">
          <nav aria-label="Breadcrumb" className="mb-4 flex flex-wrap items-center gap-1.5 text-xs text-cream-60">
            <Link href="/" className="hover:text-cream hover:underline">Home</Link>
            <span aria-hidden="true">/</span>
            <Link href="/market" className="hover:text-cream hover:underline">African Market</Link>
            <span aria-hidden="true">/</span>
            <span className="font-semibold text-gold-300">{data.storefrontName}</span>
          </nav>
          <h1 className="font-serif text-3xl font-semibold text-cream sm:text-4xl">
            {data.storefrontName}
          </h1>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-cream-75">
            <span className="rounded-full bg-cream/10 px-2.5 py-0.5 font-bold text-gold-300">
              {data.verificationStatus === "verified" ? "Verified seller" : "Servyn seller"}
            </span>
            <span>{data.products.length} active listing{data.products.length === 1 ? "" : "s"}</span>
          </div>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-cream-75">
            {data.description || `African products from ${data.storefrontName}.`}
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-[var(--sv-wrap)] px-6 py-10">
        {data.products.length === 0 ? (
          <div className="rounded-[22px] border border-line bg-surface p-10 text-center shadow-soft">
            <h2 className="font-serif text-[21px] font-semibold text-ink">
              No products listed yet
            </h2>
            <p className="mx-auto mt-2 max-w-[42ch] text-[13.5px] text-mut">
              This seller hasn&apos;t listed any products yet — check back soon,
              or browse the wider African Market.
            </p>
            <Link
              href="/market"
              className="mt-5 inline-flex rounded-full bg-leaf-800 px-5 py-2.5 text-[13px] font-semibold text-cream hover:bg-leaf-700"
            >
              Browse The Market
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {data.products.map((product) => (
              <Link
                key={product.slug}
                href={`/market/${encodeURIComponent(product.categorySlug)}/${encodeURIComponent(product.slug)}`}
                className="flex flex-col overflow-hidden rounded-[18px] border border-line bg-surface shadow-soft transition-[box-shadow,border-color,transform] duration-200 hover:-translate-y-1 hover:border-gold-300 hover:shadow-lift"
              >
                <div className="relative flex aspect-[4/3] items-center justify-center overflow-hidden bg-linear-to-br from-gold-50 via-gold-100/60 to-butter/85 p-5">
                  {product.image ? (
                    <Image
                      src={product.image}
                      alt={product.title}
                      fill
                      unoptimized
                      className="object-cover"
                    />
                  ) : (
                    <span className="font-serif text-lg font-semibold text-butter-d">
                      {product.categoryName}
                    </span>
                  )}
                </div>
                <div className="flex flex-1 flex-col p-4">
                  <span className={`self-start rounded-full px-2.5 py-0.5 text-[11px] font-bold ${stockPillClass(product.stock)}`}>
                    {stockLabel(product.stock)}
                  </span>
                  <h2 className="mt-2 font-serif text-[17px] leading-snug font-semibold text-ink">
                    {product.title}
                  </h2>
                  <p className="mt-auto pt-3 font-serif text-lg font-semibold text-ink tabular-nums">
                    {formatPence(product.priceMinor)}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        )}

        <section className="mt-10 rounded-[22px] border border-line bg-surface p-6 shadow-soft">
          <h2 className="font-serif text-xl font-semibold text-ink">
            Delivery &amp; returns
          </h2>
          <ul className="mt-2 space-y-1.5 text-[13px] text-ink-2">
            <li>
              Dispatch:{" "}
              {data.dispatchDays
                ? `within ${data.dispatchDays} working day${data.dispatchDays === 1 ? "" : "s"} of your order`
                : "confirmed by the seller at checkout"}
            </li>
            {data.deliveryNote && <li>{data.deliveryNote}</li>}
            <li>
              Returns:{" "}
              {data.returnsPolicy ?? "covered by the Servyn product returns and delivery policy"}
            </li>
          </ul>
          <Link
            href="/refunds"
            className="mt-3 inline-block text-[11.5px] font-semibold text-leaf-700 underline-offset-4 hover:underline"
          >
            Read the returns &amp; delivery policy
          </Link>
        </section>
      </div>
    </>
  );
}

export default function SellerStorefrontPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <div id="top" className="flex min-h-screen flex-col bg-cream text-ink">
      <SiteHeader />
      <main className="flex-1 pt-[var(--sv-hdr-h)]">
        <Suspense fallback={<MarketWorkspaceSkeleton />}>
          <StorefrontPageContentWrapper params={params} />
        </Suspense>
      </main>
      <SiteFooter />
    </div>
  );
}

async function StorefrontPageContentWrapper({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <StorefrontPageContent slug={slug} />;
}
