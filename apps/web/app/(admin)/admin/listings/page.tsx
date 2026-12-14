import "server-only";
import type { Metadata } from "next";
import { requireAdminPermission } from "@/lib/auth";
import { AdminForbiddenCard } from "@/components/admin/AdminForbiddenCard";
import { getDb, services, products } from "@servyn/db";
import { eq, or } from "@servyn/db";
import { AdminListingsModerationClient } from "@/components/admin/listings/AdminListingsModerationClient";
import type { FlaggedListing } from "@/components/admin/listings/AdminListingsModerationClient";

export const metadata: Metadata = {
  title: "Listings moderation — Admin",
  robots: { index: false, follow: false },
};

interface Props {
  searchParams: Promise<{ tab?: string }>;
}

export default async function AdminListingsPage({ searchParams }: Props) {
  const gate = await requireAdminPermission("admin.listings.moderate");
  if (!gate.allowed) return <AdminForbiddenCard />;

  const { tab } = await searchParams;
  const activeTab = tab === "products" ? "products" : "services";

  const db = getDb();

  const [flaggedServices, flaggedProducts] = await Promise.all([
    db
      .select({
        id: services.id,
        title: services.title,
        listingStatus: services.listingStatus,
        createdAt: services.createdAt,
        vendorId: services.vendorId,
      })
      .from(services)
      .where(or(eq(services.listingStatus, "flagged"), eq(services.listingStatus, "edit_requested")))
      .limit(100),
    db
      .select({
        id: products.id,
        title: products.title,
        listingStatus: products.listingStatus,
        createdAt: products.createdAt,
        sellerId: products.sellerId,
      })
      .from(products)
      .where(or(eq(products.listingStatus, "flagged"), eq(products.listingStatus, "edit_requested")))
      .limit(100),
  ]);

  const serviceListings: FlaggedListing[] = flaggedServices.map((s) => ({
    id: s.id,
    kind: "service" as const,
    title: s.title,
    vendorName: s.vendorId,
    listingStatus: s.listingStatus,
    createdAt: s.createdAt instanceof Date ? s.createdAt.toISOString() : String(s.createdAt),
  }));

  const productListings: FlaggedListing[] = flaggedProducts.map((p) => ({
    id: p.id,
    kind: "product" as const,
    title: p.title,
    vendorName: p.sellerId,
    listingStatus: p.listingStatus,
    createdAt: p.createdAt instanceof Date ? p.createdAt.toISOString() : String(p.createdAt),
  }));

  const displayListings = activeTab === "services" ? serviceListings : productListings;

  return (
    <div>
      <div className="mb-7">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-gold-600">
          Admin console
        </p>
        <h1 className="mt-1 font-serif text-[clamp(1.5rem,2.5vw,2rem)] font-semibold text-ink">
          Listings &amp; content moderation
        </h1>
        <p className="mt-1 text-[13.5px] text-mut">
          Flagged services and products requiring review.
        </p>
      </div>

      {/* Tab switcher */}
      <div className="mb-5 flex items-center gap-1 rounded-full border border-line bg-surface p-1 w-fit">
        {[
          { label: `Services (${serviceListings.length})`, value: "services" },
          { label: `Products (${productListings.length})`, value: "products" },
        ].map((t) => (
          <a
            key={t.value}
            href={`?tab=${t.value}`}
            className={`rounded-full px-4 py-1.5 text-[13px] font-medium transition-colors ${
              activeTab === t.value
                ? "bg-leaf-900 text-cream"
                : "text-ink-2 hover:bg-surface-2"
            }`}
          >
            {t.label}
          </a>
        ))}
      </div>

      <AdminListingsModerationClient listings={displayListings} />
    </div>
  );
}
