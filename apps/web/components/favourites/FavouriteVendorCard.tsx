"use client";

import * as React from "react";
import Link from "next/link";
import { Heart, ShieldCheck, Star } from "lucide-react";
import { useFavourite } from "@/hooks/use-favourite";
import { cn } from "@/lib/utils";
import type { FavouriteVendor } from "@servyn/shared";

export interface FavouriteVendorCardProps {
  item: FavouriteVendor;
  /** Called after the card has faded out (so the parent can remove it from the list). */
  onRemoved: (vendorId: string) => void;
}

/**
 * Card for a saved vendor on the /saved page (page inventory §4.9).
 *
 * Heart button: optimistic remove; card fades out then calls onRemoved.
 * "Book now" CTA: direct link to /book/[serviceId] — no rebookFrom param needed
 * because the favourites page has no past booking context (AD-18-03).
 */
export function FavouriteVendorCard({ item, onRemoved }: FavouriteVendorCardProps) {
  const { saved, loading, toggle } = useFavourite(item.vendorId, true);
  const [removing, setRemoving] = React.useState(false);

  // Ref-guarded to prevent the double-click race (two clicks within the same
  // render batch both passing the `removing` state check).
  const removingRef = React.useRef(false);
  // Store the timeout ID so we can cancel it on unmount.
  const timeoutRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    return () => {
      if (timeoutRef.current !== null) {
        window.clearTimeout(timeoutRef.current);
      }
    };
  }, []);

  /**
   * Handle the remove action: start the CSS fade-out immediately, then
   * call toggle() (fires the DELETE request) and schedule the parent callback
   * after the CSS transition completes.
   * Uses a ref guard so rapid double-clicks are ignored.
   */
  function handleRemove() {
    if (loading || removingRef.current) return;
    removingRef.current = true;
    setRemoving(true);
    void toggle();
    timeoutRef.current = window.setTimeout(() => {
      timeoutRef.current = null;
      onRemoved(item.vendorId);
    }, 280);
  }

  const displayRating =
    item.ratingAvg !== null ? (item.ratingAvg / 100).toFixed(1) : null;

  return (
    <article
      className={cn(
        "flex flex-col rounded-[18px] border border-line bg-surface p-5 shadow-soft transition-all duration-300",
        removing && "pointer-events-none opacity-0 scale-[0.97]",
      )}
    >
      {/* Header row */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="truncate font-serif text-[1.05rem] font-semibold text-ink">
              {item.businessName}
            </h3>
            {item.verificationStatus === "verified" && (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-mint px-2.5 py-0.5 text-[11px] font-bold text-mint-d">
                <ShieldCheck className="size-3" aria-hidden="true" />
                Verified
              </span>
            )}
          </div>

          {/* Rating */}
          <div className="mt-1.5 flex items-center gap-1.5">
            {displayRating !== null ? (
              <>
                <div className="flex items-center gap-0.5" aria-hidden="true">
                  {[0, 1, 2, 3, 4].map((i) => (
                    <Star
                      key={i}
                      className="size-3 fill-gold-500 text-gold-500"
                      strokeWidth={1.5}
                    />
                  ))}
                </div>
                <span className="text-[12.5px] tabular-nums text-ink-2">
                  <span className="font-semibold">{displayRating}</span>{" "}
                  <span className="text-mut">({item.ratingCount})</span>
                </span>
              </>
            ) : (
              <span className="text-[12px] text-mut">No reviews yet</span>
            )}
          </div>
        </div>

        {/* Heart / remove button */}
        <button
          type="button"
          aria-label={`Remove ${item.businessName} from saved vendors`}
          aria-pressed={saved}
          onClick={handleRemove}
          disabled={loading || removing}
          className={cn(
            "flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors",
            saved
              ? "bg-surface-2 text-red hover:bg-blush/40"
              : "bg-leaf-50 text-leaf-500 hover:bg-leaf-100",
          )}
        >
          <Heart
            className={cn("size-4", saved && "fill-red")}
            strokeWidth={1.85}
            aria-hidden="true"
          />
        </button>
      </div>

      {/* Footer row */}
      <div className="mt-4 flex items-center justify-between gap-3 border-t border-line pt-4">
        <Link
          href={`/services/${encodeURIComponent(item.vendorSlug)}`}
          className="text-[13px] font-semibold text-leaf-700 hover:underline"
        >
          View profile
        </Link>

        {item.service !== null ? (
          <Link
            href={`/book/${encodeURIComponent(item.service.serviceId)}`}
            className="inline-flex items-center gap-1.5 rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-4 py-2 text-[13px] font-semibold text-gold-ink shadow-gold active:scale-[0.97]"
          >
            Book now
          </Link>
        ) : (
          <span className="text-[12px] text-mut">No services listed</span>
        )}
      </div>
    </article>
  );
}
