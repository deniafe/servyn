import "server-only";
import type { Metadata } from "next";
import Link from "next/link";
import { forbidden } from "next/navigation";
import { requireAdminPermission } from "@/lib/auth";
import { getDb } from "@servyn/db";
import { createAdminRepository } from "@servyn/domain-admin";
import { createLogger } from "@servyn/observability";
import { AdminListingsModerationClient } from "@/components/admin/listings/AdminListingsModerationClient";
import type { FlaggedListing } from "@/components/admin/listings/AdminListingsModerationClient";

const logger = createLogger({ service: "web", module: "admin.listings" });

export const metadata: Metadata = {
  title: "Listings moderation — Admin",
  robots: { index: false, follow: false },
};

interface Props {
  searchParams: Promise<{ tab?: string }>;
}

function toSafeIso(val: unknown): string {
  if (val instanceof Date && !Number.isNaN(val.getTime())) return val.toISOString();
  if (typeof val === "string") {
    const parsed = new Date(val);
    if (!Number.isNaN(parsed.getTime())) return parsed.toISOString();
  }
  return new Date(0).toISOString();
}

export default async function AdminListingsPage({ searchParams }: Props) {
  const gate = await requireAdminPermission("admin.listings.moderate");
  if (!gate.allowed) forbidden();

  const { tab } = await searchParams;
  const activeTab = tab === "products" ? "products" : "services";

  const repo = createAdminRepository(getDb());
  let serviceListings: FlaggedListing[] = [];
  let productListings: FlaggedListing[] = [];
  let loadError = false;

  try {
    const res = await repo.findFlaggedListingsForAdmin();
    serviceListings = res.serviceListings.map((s) => ({
      ...s,
      createdAt: toSafeIso(s.createdAt),
    }));
    productListings = res.productListings.map((p) => ({
      ...p,
      createdAt: toSafeIso(p.createdAt),
    }));
  } catch (err) {
    loadError = true;
    logger.error("Failed to load flagged listings", {
      err: err instanceof Error ? err.message : String(err),
    });
  }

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
      <div
        role="tablist"
        aria-label="Listing moderation types"
        className="mb-5 flex items-center gap-1 rounded-full border border-line bg-surface p-1 w-fit"
      >
        {[
          { label: `Services (${serviceListings.length})`, value: "services" },
          { label: `Products (${productListings.length})`, value: "products" },
        ].map((t) => (
          <Link
            key={t.value}
            role="tab"
            aria-selected={activeTab === t.value}
            href={`/admin/listings?tab=${t.value}`}
            className={`rounded-full px-4 py-1.5 text-[13px] font-medium transition-colors ${
              activeTab === t.value
                ? "bg-leaf-900 text-cream"
                : "text-ink-2 hover:bg-surface-2"
            }`}
          >
            {t.label}
          </Link>
        ))}
      </div>

      {loadError ? (
        <div className="rounded-lg border border-line bg-blush px-4 py-3 text-[13px] text-blush-d">
          Could not load flagged listings right now. Please refresh or check server logs.
        </div>
      ) : (
        <AdminListingsModerationClient listings={displayListings} />
      )}
    </div>
  );
}
