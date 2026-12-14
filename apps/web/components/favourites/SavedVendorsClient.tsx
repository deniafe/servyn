"use client";

import * as React from "react";
import Link from "next/link";
import { CheckCircle2, Heart, Search } from "lucide-react";
import { FavouriteVendorCard } from "./FavouriteVendorCard";
import type { FavouriteVendor } from "@servyn/shared";

export interface SavedVendorsClientProps {
  initialItems: FavouriteVendor[];
}

/**
 * Client shell that owns the removal animation and status announcement.
 *
 * When an item is removed:
 * - The card fades out via FavouriteVendorCard's CSS transition.
 * - A brief `role="status"` banner announces the removal to screen readers and
 *   sighted users. It auto-dismisses after 3 seconds.
 * - If the last item is removed, the full empty state (matching the server-side
 *   empty state design) is rendered with a live region so screen readers hear
 *   the transition.
 */
export function SavedVendorsClient({ initialItems }: SavedVendorsClientProps) {
  const [items, setItems] = React.useState<FavouriteVendor[]>(initialItems);
  const [removedName, setRemovedName] = React.useState<string | null>(null);
  const dismissRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    return () => {
      if (dismissRef.current !== null) window.clearTimeout(dismissRef.current);
    };
  }, []);

  function handleRemoved(vendorId: string) {
    const removed = items.find((item) => item.vendorId === vendorId);
    setItems((prev) => prev.filter((item) => item.vendorId !== vendorId));
    if (removed) {
      setRemovedName(removed.businessName);
      if (dismissRef.current !== null) window.clearTimeout(dismissRef.current);
      dismissRef.current = window.setTimeout(() => {
        dismissRef.current = null;
        setRemovedName(null);
      }, 3000);
    }
  }

  if (items.length === 0) {
    return (
      // aria-live so screen readers hear this state transition.
      <div
        role="status"
        aria-live="polite"
        className="flex flex-col items-center justify-center rounded-[18px] border border-dashed border-line bg-surface py-16 text-center shadow-soft"
      >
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
          <Search className="size-3.5" aria-hidden="true" />
          Find a service
        </Link>
      </div>
    );
  }

  return (
    <div>
      {/* Removal confirmation banner — aria-live so screen readers hear it */}
      {removedName !== null && (
        <div
          role="status"
          aria-live="polite"
          className="mb-5 flex items-center gap-2.5 rounded-lg border border-leaf-200 bg-leaf-50 px-4 py-3 text-[13.5px] font-semibold text-mint-d"
        >
          <CheckCircle2 className="size-4 shrink-0 text-leaf-600" aria-hidden="true" />
          <span>
            <span className="text-ink">{removedName}</span> removed from saved vendors.
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => (
          <FavouriteVendorCard key={item.vendorId} item={item} onRemoved={handleRemoved} />
        ))}
      </div>
    </div>
  );
}
