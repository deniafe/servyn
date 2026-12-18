import "server-only";
import type { Metadata } from "next";
import { forbidden } from "next/navigation";
import { requireAdminPermission } from "@/lib/auth";
import { getDb, services, products, vendorProfiles, supportTickets } from "@servyn/db";
import { and, eq, inArray, or } from "@servyn/db";
import { AdminListingsModerationClient } from "@/components/admin/listings/AdminListingsModerationClient";
import type { FlaggedListing } from "@/components/admin/listings/AdminListingsModerationClient";

export const metadata: Metadata = {
  title: "Listings moderation — Admin",
  robots: { index: false, follow: false },
};

interface Props {
  searchParams: Promise<{ tab?: string }>;
}

function extractReportedListingIds(notesList: unknown[]): string[] {
  const ids = new Set<string>();
  for (const rawNotes of notesList) {
    if (!Array.isArray(rawNotes)) continue;
    for (const entry of rawNotes) {
      if (typeof entry !== "object" || entry === null) continue;
      const kind = "subjectKind" in entry ? entry.subjectKind : undefined;
      const id = "subjectId" in entry ? entry.subjectId : undefined;
      if (kind === "listing" && typeof id === "string" && id.length > 0) {
        ids.add(id);
      }
    }
  }
  return [...ids];
}

export default async function AdminListingsPage({ searchParams }: Props) {
  const gate = await requireAdminPermission("admin.listings.moderate");
  if (!gate.allowed) forbidden();

  const { tab } = await searchParams;
  const activeTab = tab === "products" ? "products" : "services";

  const db = getDb();

  const openListingReportTickets = await db
    .select({ notes: supportTickets.notes })
    .from(supportTickets)
    .where(
      and(
        eq(supportTickets.queue, "listing_reports"),
        inArray(supportTickets.state, ["open", "in_progress"]),
      ),
    )
    .limit(200);

  const reportedIds = extractReportedListingIds(
    openListingReportTickets.map((t) => t.notes),
  );

  const [flaggedServices, flaggedProducts] = await Promise.all([
    db
      .select({
        id: services.id,
        title: services.title,
        listingStatus: services.listingStatus,
        createdAt: services.createdAt,
        vendorId: services.vendorId,
        vendorName: vendorProfiles.businessName,
      })
      .from(services)
      .leftJoin(vendorProfiles, eq(services.vendorId, vendorProfiles.id))
      .where(
        reportedIds.length > 0
          ? or(
              eq(services.listingStatus, "flagged"),
              eq(services.listingStatus, "edit_requested"),
              and(
                inArray(services.id, reportedIds),
                inArray(services.listingStatus, ["active", "paused", "draft"]),
              ),
            )
          : or(eq(services.listingStatus, "flagged"), eq(services.listingStatus, "edit_requested")),
      )
      .limit(100),
    db
      .select({
        id: products.id,
        title: products.title,
        listingStatus: products.listingStatus,
        createdAt: products.createdAt,
        sellerId: products.sellerId,
        vendorName: vendorProfiles.businessName,
      })
      .from(products)
      .leftJoin(vendorProfiles, eq(products.sellerId, vendorProfiles.userId))
      .where(
        reportedIds.length > 0
          ? or(
              eq(products.listingStatus, "flagged"),
              eq(products.listingStatus, "edit_requested"),
              and(
                inArray(products.id, reportedIds),
                inArray(products.listingStatus, ["active", "paused", "draft"]),
              ),
            )
          : or(eq(products.listingStatus, "flagged"), eq(products.listingStatus, "edit_requested")),
      )
      .limit(100),
  ]);

  const serviceListings: FlaggedListing[] = flaggedServices.map((s) => ({
    id: s.id,
    kind: "service" as const,
    title: s.title,
    vendorName: s.vendorName ?? s.vendorId,
    listingStatus: s.listingStatus,
    createdAt: s.createdAt instanceof Date ? s.createdAt.toISOString() : String(s.createdAt),
  }));

  const productListings: FlaggedListing[] = flaggedProducts.map((p) => ({
    id: p.id,
    kind: "product" as const,
    title: p.title,
    vendorName: p.vendorName ?? p.sellerId,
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
