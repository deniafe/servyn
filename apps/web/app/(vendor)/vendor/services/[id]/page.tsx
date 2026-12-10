import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getDb } from "@servyn/db";
import { createVendorRepository } from "@servyn/domain-catalog";
import { requireRole } from "@/lib/auth";
import { ServiceEditorForm } from "@/components/vendor/ServiceEditorForm";

export const metadata: Metadata = {
  title: "Edit service — Servyn Vendor",
};

async function EditServiceContent({ id }: { id: string }) {
  const gate = await requireRole("vendor", {
    requireMfa: false,
    returnTo: `/vendor/services/${id}`,
  });
  if (!gate.allowed) return null;

  const vendor = gate.session.identity.vendorProfile;
  if (!vendor) return null;

  const vendorRepo = createVendorRepository(getDb());
  const service = await vendorRepo.findServiceById(id);

  if (!service || (service.vendorId as string) !== (vendor.id as string)) {
    notFound();
  }

  return (
    <div className="mx-auto max-w-[700px]">
      <div className="mb-7">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-gold-600">
          Vendor dashboard
        </p>
        <h1 className="mt-1.5 font-serif text-[clamp(1.4rem,2.5vw,1.8rem)] font-semibold leading-[1.15] tracking-[-0.02em] text-ink">
          Edit service
        </h1>
        <p className="mt-1.5 max-w-[52ch] text-[14px] leading-[1.6] text-ink-2">
          Editing <strong className="font-semibold text-ink">{service.title}</strong>.
        </p>
      </div>

      <div className="rounded-lg border border-line bg-surface p-6 shadow-soft sm:p-8">
        <ServiceEditorForm mode="edit" service={service} />
      </div>

      <div className="mt-6">
        <Link
          href="/vendor/services"
          className="text-[13.5px] font-medium text-leaf-700 transition-colors hover:text-leaf-900"
        >
          ← Back to services
        </Link>
      </div>
    </div>
  );
}

export default async function EditServicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <Suspense
      fallback={<div className="mx-auto max-w-[700px] h-64 animate-pulse rounded-lg bg-surface" />}
    >
      <EditServiceContent id={id} />
    </Suspense>
  );
}
