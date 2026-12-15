import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getDb } from "@servyn/db";
import { createVendorRepository, createCatalogRepository } from "@servyn/domain-catalog";
import { requireAuth } from "@/lib/auth";
import { getFeeConfig } from "@/lib/fee-config";
import { isTestPaymentsEnabled, rebookDraft } from "@/lib/booking-service";
import { isKillSwitchOpen } from "@servyn/observability";
import { BookingWizard } from "@/components/booking/BookingWizard";

export const metadata: Metadata = {
  title: "Book service — Servyn",
  robots: { index: false, follow: false },
};

async function BookServiceContent({
  params,
  searchParams,
}: {
  params: Promise<{ serviceId: string }>;
  searchParams: Promise<{ rebookFrom?: string; slot?: string }>;
}) {
  const session = await requireAuth();
  const { serviceId } = await params;
  const { rebookFrom, slot: rawSlot } = await searchParams;
  const initialSlot =
    rawSlot && !Number.isNaN(Date.parse(rawSlot)) ? new Date(rawSlot).toISOString() : null;

  const db = getDb();
  const vendorRepo = createVendorRepository(db);
  let service = await vendorRepo.findServiceById(serviceId);
  let vendor = service ? await vendorRepo.findVendorProfileById(service.vendorId) : null;

  if (!service) {
    const vendorBySlug = await vendorRepo.findVendorProfileBySlug(serviceId);
    if (vendorBySlug) {
      const activeServices = await vendorRepo.findActiveServicesByVendorId(
        vendorBySlug.id as string,
      );
      service = activeServices[0] ?? null;
      vendor = vendorBySlug;
    }
  }

  if (!service || service.listingStatus !== "active" || !vendor) {
    notFound();
  }

  if (service.bookingModel === "quote") {
    return (
      <div className="mx-auto max-w-[640px] rounded-lg border border-line bg-surface p-8 shadow-soft">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-gold-600">
          Quote-based service
        </p>
        <h1 className="mt-1.5 font-serif text-[1.6rem] font-semibold leading-tight text-ink">
          {service.title}
        </h1>
        <p className="mt-2 text-[14px] leading-[1.6] text-ink-2">
          {vendor.businessName} prices this service by bespoke quote. Request a quote from their
          profile to receive an itemised price before paying.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href={`/services/${encodeURIComponent(vendor.slug)}`}
            className="rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-5 py-2.5 text-[13.5px] font-semibold text-gold-ink shadow-gold"
          >
            Go to {vendor.businessName}
          </Link>
          <Link
            href="/quotes"
            className="rounded-full border border-line-2 bg-surface-2 px-5 py-2.5 text-[13.5px] font-medium text-ink-2"
          >
            My quotes
          </Link>
        </div>
      </div>
    );
  }

  let rebookAddOns: Array<{ id: string; quantity: number }> = [];
  let rebookNotes: string | null = null;
  if (rebookFrom) {
    try {
      const draftRes = await rebookDraft(rebookFrom, session.identity.user.id as string);
      if (draftRes.ok && draftRes.draft.serviceId === (service.id as string)) {
        rebookAddOns = [...draftRes.draft.previousAddOns];
        rebookNotes = draftRes.draft.eventDetailsTemplate?.notes ?? null;
      }
    } catch {
      // Ignore invalid/unauthorized rebookFrom; proceed with fresh wizard
    }
  }

  const feeConfig = getFeeConfig();
  const childcareEnhancedEnabled = isKillSwitchOpen("childcare.enhanced");

  // Resolve the service category trust tier
  let isEnhancedTier = false;
  if (childcareEnhancedEnabled && service.categoryId) {
    try {
      const catalogRepo = createCatalogRepository(db);
      const category = await catalogRepo.findCategoryById(service.categoryId);
      isEnhancedTier = category?.trustTier === "enhanced";
    } catch {
      // Non-critical — degrade gracefully to standard tier
    }
  }

  return (
    <div>
      <div className="mx-auto mb-6 max-w-[640px]">
        <Link
          href={`/services/${encodeURIComponent(vendor.slug)}`}
          className="text-[13px] font-medium text-leaf-700 hover:text-leaf-900"
        >
          ← Back to {vendor.businessName}
        </Link>
      </div>
      <BookingWizard
        serviceId={service.id as string}
        serviceTitle={service.title}
        servicePriceMinor={service.price.amountMinor}
        durationMinutes={service.durationMinutes}
        bookingModel={service.bookingModel}
        vendorName={vendor.businessName}
        vendorSlug={vendor.slug}
        addOns={(service.addOns ?? []).map((a) => ({
          id: a.id,
          name: a.name,
          priceMinor: a.priceMinor,
          description: a.description,
        }))}
        depositMinor={service.depositMinor}
        feeModel={feeConfig.model}
        testPaymentsEnabled={isTestPaymentsEnabled()}
        rebookAddOns={rebookAddOns}
        rebookNotes={rebookNotes}
        isEnhancedTier={isEnhancedTier}
        initialSlot={initialSlot}
      />
    </div>
  );
}

export default function BookServicePage(props: {
  params: Promise<{ serviceId: string }>;
  searchParams: Promise<{ rebookFrom?: string; slot?: string }>;
}) {
  return (
    <Suspense
      fallback={<div className="mx-auto h-96 max-w-[640px] animate-pulse rounded-lg bg-surface" />}
    >
      <BookServiceContent params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}
