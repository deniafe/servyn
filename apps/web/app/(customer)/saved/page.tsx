import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { Heart, Search } from "lucide-react";
import { requireAuth } from "@/lib/auth";
import { getDb } from "@servyn/db";
import { createFavouritesRepository } from "@servyn/domain-booking";
import { asUserId } from "@servyn/core";
import { SavedVendorsClient } from "@/components/favourites/SavedVendorsClient";

export const metadata: Metadata = {
  title: "Saved vendors — Servyn",
  robots: { index: false, follow: false },
};

async function SavedVendorsContent() {
  const session = await requireAuth();
  const db = getDb();
  const repo = createFavouritesRepository(db);
  const items = await repo.listFavourites(asUserId(session.identity.user.id as string));

  const serialised = items.map((item) => ({
    favouriteId: item.favouriteId,
    vendorId: item.vendorId,
    vendorSlug: item.vendorSlug,
    businessName: item.businessName,
    ratingAvg: item.ratingAvg,
    ratingCount: item.ratingCount,
    verificationStatus: item.verificationStatus,
    savedAt: item.savedAt.toISOString(),
    service: item.service,
  }));

  return (
    <div className="mx-auto max-w-[920px]">
      {/* Page header */}
      <div className="mb-8 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-gold-600">
            Customer account
          </p>
          <h1 className="mt-1.5 flex items-center gap-3 font-serif text-[clamp(1.5rem,2.5vw,2rem)] font-semibold leading-[1.15] tracking-[-0.02em] text-ink">
            Saved vendors
            {items.length > 0 && (
              <span className="rounded-full bg-gold-100 px-3 py-0.5 font-sans text-[14px] font-bold text-butter-d">
                {items.length}
              </span>
            )}
          </h1>
          <p className="mt-1 text-[13.5px] text-mut">
            Your favourites — book any of them in one tap.
          </p>
        </div>
        <Link
          href="/services"
          className="rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-5 py-2.5 text-[13.5px] font-semibold text-gold-ink shadow-gold active:scale-[0.97]"
        >
          <span className="flex items-center gap-1.5">
            <Search className="size-3.5" aria-hidden="true" />
            Find more vendors
          </span>
        </Link>
      </div>

      {items.length === 0 ? (
        /* Empty state */
        <div className="flex flex-col items-center justify-center rounded-[18px] border border-dashed border-line bg-surface py-16 text-center shadow-soft">
          <div className="mb-4 flex size-14 items-center justify-center rounded-full bg-gold-100">
            <Heart className="size-6 text-gold-500" strokeWidth={1.75} aria-hidden="true" />
          </div>
          <h2 className="font-serif text-[1.2rem] font-semibold text-ink">
            No saved vendors yet
          </h2>
          <p className="mt-2 max-w-[300px] text-[13.5px] text-mut">
            Tap the heart on any vendor profile to save them here and book them in one tap.
          </p>
          <Link
            href="/services"
            className="mt-6 inline-flex items-center gap-1.5 rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-5 py-2.5 text-[14px] font-semibold text-gold-ink shadow-gold active:scale-[0.97]"
          >
            Find a service
          </Link>
        </div>
      ) : (
        <SavedVendorsClient initialItems={serialised} />
      )}
    </div>
  );
}

export default function SavedVendorsPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-[920px]">
          <div className="mb-8 h-16 animate-pulse rounded-lg bg-surface" />
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-40 animate-pulse rounded-[18px] bg-surface" />
            ))}
          </div>
        </div>
      }
    >
      <SavedVendorsContent />
    </Suspense>
  );
}
