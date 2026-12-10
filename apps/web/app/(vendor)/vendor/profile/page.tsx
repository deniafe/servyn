import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getDb } from "@servyn/db";
import {
  createCatalogRepository,
  createVendorRepository,
  findClosestArea,
} from "@servyn/domain-catalog";
import { requireRole } from "@/lib/auth";
import { VendorProfileForm } from "@/components/vendor/VendorProfileForm";

export const metadata: Metadata = {
  title: "Edit profile — Servyn Vendor",
};

async function ProfileContent() {
  const gate = await requireRole("vendor", { requireMfa: false, returnTo: "/vendor/profile" });
  if (!gate.allowed) return null;

  const vendor = gate.session.identity.vendorProfile;
  if (!vendor) return null;

  const db = getDb();
  const [full, locations] = await Promise.all([
    createVendorRepository(db).findVendorProfileById(vendor.id as string),
    createCatalogRepository(db).listLocations(true),
  ]);
  if (!full) notFound();

  const initialLocationSlug = findClosestArea(locations, full.serviceAreaCenter)?.slug ?? "";

  return (
    <div className="mx-auto max-w-[700px]">
      <div className="mb-7">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-gold-600">
          Vendor dashboard
        </p>
        <h1 className="mt-1.5 font-serif text-[clamp(1.4rem,2.5vw,1.8rem)] font-semibold leading-[1.15] tracking-[-0.02em] text-ink">
          Edit your public profile
        </h1>
        <p className="mt-1.5 max-w-[52ch] text-[14px] leading-[1.6] text-ink-2">
          Your profile appears on{" "}
          <Link
            href={`/services/${full.slug}`}
            className="font-medium text-leaf-700 underline-offset-2 hover:underline"
            target="_blank"
            rel="noopener noreferrer"
          >
            /services/{full.slug}
          </Link>
          . Changes are live immediately.
        </p>
      </div>

      <div className="rounded-lg border border-line bg-surface p-6 shadow-soft sm:p-8">
        <VendorProfileForm vendor={full} initialLocationSlug={initialLocationSlug} />
      </div>

      <div className="mt-6 flex flex-wrap gap-4">
        <Link
          href="/vendor"
          className="text-[13.5px] font-medium text-leaf-700 transition-colors hover:text-leaf-900"
        >
          ← Back to dashboard
        </Link>
        <Link
          href={`/services/${full.slug}`}
          target="_blank"
          rel="noopener noreferrer"
          className="text-[13.5px] font-medium text-mut transition-colors hover:text-ink"
        >
          View public profile ↗
        </Link>
      </div>
    </div>
  );
}

export default function VendorProfilePage() {
  return (
    <Suspense
      fallback={<div className="mx-auto max-w-[700px] h-64 animate-pulse rounded-lg bg-surface" />}
    >
      <ProfileContent />
    </Suspense>
  );
}
