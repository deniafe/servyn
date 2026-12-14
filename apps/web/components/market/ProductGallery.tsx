"use client";
import * as React from "react";
import Image from "next/image";
import { ImageIcon } from "lucide-react";
import { ImageZoomDialog } from "@/components/market/ImageZoomDialog";
import { MarketProductIllustration } from "@/components/market/MarketProductIllustration";
import type { MarketProductId } from "@/lib/mock-market";
import { cn } from "@/lib/utils";

export interface ProductGalleryProps {
  photos: ReadonlyArray<{ url: string; alt?: string }>;
  title: string;
  /** Mock-catalogue illustration id, used only when a listing has no photos. */
  fallbackIllustrationId?: MarketProductId;
}

/** Product detail gallery with thumbnail rail and zoom dialog (U24). */
export function ProductGallery({ photos, title, fallbackIllustrationId }: ProductGalleryProps) {
  const [selectedIdx, setSelectedIdx] = React.useState(0);
  const [zoomOpen, setZoomOpen] = React.useState(false);
  const urls = photos.map((photo) => photo.url).filter((url) => url.startsWith("https://"));
  const active = urls[selectedIdx] ?? null;
  const activeAlt = photos[selectedIdx]?.alt ?? title;

  return (
    <div className="space-y-3">
      <button
        type="button"
        onClick={() => urls.length > 0 && setZoomOpen(true)}
        aria-label={urls.length > 0 ? `Zoom ${title} photo` : `${title} photo`}
        className="relative flex aspect-[4/3] w-full cursor-zoom-in items-center justify-center overflow-hidden rounded-[22px] border border-line bg-linear-to-b from-surface-2 via-gold-50/70 to-butter/55 shadow-soft"
      >
        {active ? (
          <Image src={active} alt={activeAlt} fill unoptimized className="object-cover" />
        ) : fallbackIllustrationId ? (
          <MarketProductIllustration id={fallbackIllustrationId} className="scale-125" />
        ) : (
          <span className="flex size-14 items-center justify-center rounded-full bg-gold-100 text-butter-d">
            <ImageIcon className="size-6" aria-hidden="true" />
          </span>
        )}
      </button>
      {urls.length > 1 && (
        <div className="grid grid-cols-4 gap-2.5">
          {urls.map((url, idx) => (
            <button
              key={`${idx}-${url.slice(0, 24)}`}
              type="button"
              onClick={() => setSelectedIdx(idx)}
              aria-label={`Show ${title} photo ${idx + 1}`}
              className={cn(
                "relative aspect-square cursor-pointer overflow-hidden rounded-xl border-2 transition-colors",
                selectedIdx === idx ? "border-leaf-800" : "border-line hover:border-gold-400",
              )}
            >
              <Image
                src={url}
                alt={`${title} view ${idx + 1}`}
                fill
                unoptimized
                className="object-cover"
              />
            </button>
          ))}
        </div>
      )}
      <ImageZoomDialog
        open={zoomOpen}
        onOpenChange={setZoomOpen}
        src={active}
        alt={activeAlt}
      />
    </div>
  );
}
