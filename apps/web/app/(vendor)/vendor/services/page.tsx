import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { getDb } from "@servyn/db";
import { createVendorRepository, createCatalogRepository } from "@servyn/domain-catalog";
import { requireRole } from "@/lib/auth";
import { ServiceCard } from "@/components/vendor/ServiceCard";

export const metadata: Metadata = {
  title: "My services — Servyn Vendor",
};

async function ServicesContent() {
  const gate = await requireRole("vendor", { requireMfa: false, returnTo: "/vendor/services" });
  if (!gate.allowed) return null;

  const vendor = gate.session.identity.vendorProfile;
  if (!vendor) return null;

  const db = getDb();
  const vendorRepo = createVendorRepository(db);
  const catalogRepo = createCatalogRepository(db);

  const [services, categoryRows] = await Promise.all([
    vendorRepo.findServicesByVendorId(vendor.id as string),
    catalogRepo.listCategories("service"),
  ]);

  const categoryNameById = new Map(categoryRows.map((c) => [c.id as string, c.name]));

  const activeServices = services.filter((s) => s.listingStatus !== "deleted");

  return (
    <div className="mx-auto max-w-[860px]">
      {/* Header */}
      <div className="mb-7 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-gold-600">
            Vendor dashboard
          </p>
          <h1 className="mt-1.5 font-serif text-[clamp(1.5rem,2.5vw,2rem)] font-semibold leading-[1.15] tracking-[-0.02em] text-ink">
            My services
          </h1>
          <p className="mt-1.5 text-[14px] leading-[1.6] text-ink-2">
            {activeServices.length === 0
              ? "You haven't listed any services yet."
              : `${activeServices.length} service${activeServices.length === 1 ? "" : "s"} listed.`}
          </p>
        </div>
        <Link
          href="/vendor/services/new"
          className="inline-flex items-center gap-2 rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-5 py-2.5 text-[13.5px] font-semibold text-gold-ink shadow-gold transition-opacity hover:opacity-90"
        >
          <Plus className="size-4" strokeWidth={2} aria-hidden="true" />
          Add new service
        </Link>
      </div>

      {/* Services list */}
      {activeServices.length === 0 ? (
        <div className="rounded-lg border border-dashed border-line-2 bg-surface px-8 py-16 text-center shadow-soft">
          <p className="font-serif text-[17px] font-semibold text-ink">No services yet</p>
          <p className="mt-2 max-w-[40ch] mx-auto text-[14px] leading-[1.6] text-ink-2">
            Add your first service to appear in search results and on your public profile.
          </p>
          <Link
            href="/vendor/services/new"
            className="mt-5 inline-flex items-center gap-2 rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-5 py-2.5 text-[13.5px] font-semibold text-gold-ink shadow-gold transition-opacity hover:opacity-90"
          >
            <Plus className="size-4" strokeWidth={2} aria-hidden="true" />
            Add your first service
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {activeServices.map((service) => (
            <ServiceCard
              key={service.id as string}
              service={service}
              categoryName={categoryNameById.get(service.categoryId)}
            />
          ))}
        </div>
      )}

      {/* Back link */}
      <div className="mt-8">
        <Link
          href="/vendor"
          className="text-[13.5px] font-medium text-leaf-700 transition-colors hover:text-leaf-900"
        >
          ← Back to dashboard
        </Link>
      </div>
    </div>
  );
}

export default function VendorServicesPage() {
  return (
    <Suspense
      fallback={<div className="mx-auto max-w-[860px] h-64 animate-pulse rounded-lg bg-surface" />}
    >
      <ServicesContent />
    </Suspense>
  );
}
