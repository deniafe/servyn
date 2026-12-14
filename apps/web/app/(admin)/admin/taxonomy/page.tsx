import { Suspense } from "react";
import type { Metadata } from "next";
import { requireAdminPermission } from "@/lib/auth";
import { AdminForbiddenCard } from "@/components/admin/AdminForbiddenCard";
import { getCategoryTree } from "@/lib/data/taxonomy";
import { getDb } from "@servyn/db";
import { createCatalogRepository, createCatalogService } from "@servyn/domain-catalog";
import { TaxonomyManagerClient } from "@/components/admin/taxonomy/TaxonomyManagerClient";

export const metadata: Metadata = {
  title: "Taxonomy manager — Servyn Admin",
};

async function TaxonomyContent() {
  const gate = await requireAdminPermission("admin.taxonomy.manage");
  if (!gate.allowed) return <AdminForbiddenCard />;

  const catalogService = createCatalogService(createCatalogRepository(getDb()));
  const [serviceTree, productTree, locations] = await Promise.all([
    getCategoryTree("service"),
    getCategoryTree("product"),
    catalogService.listLocations(false),
  ]);

  return (
    <div>
      <div className="mb-7">
        <p className="text-[11px] font-bold tracking-[0.14em] uppercase text-gold-600">
          Admin console
        </p>
        <h1 className="mt-2 font-serif text-[clamp(1.6rem,2.5vw,2rem)] font-semibold leading-[1.15] tracking-[-0.02em] text-ink">
          Category &amp; Locations taxonomy
        </h1>
        <p className="mt-2 max-w-[60ch] text-[14px] leading-[1.6] text-ink-2">
          Manage the canonical category taxonomy and service-area locations. These drive every
          category surface, filter rail, and listing validation on Servyn.
        </p>
      </div>

      <TaxonomyManagerClient
        serviceTree={serviceTree}
        productTree={productTree}
        locations={locations}
      />
    </div>
  );
}

export default function TaxonomyPage() {
  return (
    <Suspense fallback={<div className="h-64 animate-pulse rounded-lg bg-surface" />}>
      <TaxonomyContent />
    </Suspense>
  );
}
