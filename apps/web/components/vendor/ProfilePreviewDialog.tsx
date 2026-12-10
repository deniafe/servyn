"use client";

import * as React from "react";
import { Eye, Globe, MapPin, ShieldCheck, Star } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

interface ProfilePreviewDialogProps {
  businessName: string;
  description: string;
  policiesText: string;
  areaLabel: string;
  bookingModel: "request" | "instant" | "quote";
  galleryImages: string[];
  socialLinks: {
    instagram?: string;
    twitter?: string;
    tiktok?: string;
    website?: string;
  };
  ratingAvg: number;
  ratingCount: number;
  verified: boolean;
}

export function ProfilePreviewDialog({
  businessName,
  description,
  policiesText,
  areaLabel,
  bookingModel,
  galleryImages,
  socialLinks,
  ratingAvg,
  ratingCount,
  verified,
}: ProfilePreviewDialogProps) {
  const [open, setOpen] = React.useState(false);

  const initials =
    businessName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? "")
      .join("") || "SV";

  const bookingLabel =
    bookingModel === "instant"
      ? "Instant booking"
      : bookingModel === "quote"
        ? "Quote only"
        : "Request & accept";

  const activeSocials = Object.entries(socialLinks).filter(([, v]) => Boolean(v));

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button
          type="button"
          className="inline-flex items-center gap-2 rounded-full border border-line-2 bg-surface-2 px-5 py-2.5 text-[13.5px] font-semibold text-ink-2 transition-colors hover:border-gold-500 hover:text-ink"
        >
          <Eye className="size-4 text-gold-600" strokeWidth={1.75} aria-hidden="true" />
          Preview profile
        </button>
      </DialogTrigger>
      <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto rounded-lg border border-line bg-surface p-6 shadow-modal">
        <DialogHeader>
          <DialogTitle className="font-serif text-[20px] font-semibold text-ink">
            Public profile preview
          </DialogTitle>
          <DialogDescription className="text-[13px] text-mut">
            Read-only preview of how customers see your profile. Precise addresses are never shown.
          </DialogDescription>
        </DialogHeader>

        <div className="mt-4 space-y-5">
          {/* Header card */}
          <div className="rounded-lg border border-line bg-cream p-5">
            <div className="flex items-start gap-4">
              <div className="flex size-14 shrink-0 items-center justify-center rounded-[15px] bg-linear-to-br from-grad-gold-1 to-grad-gold-3 font-serif text-[18px] font-semibold text-gold-ink">
                {initials}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-serif text-[20px] font-semibold text-ink">
                    {businessName || "Your business name"}
                  </h3>
                  {verified && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-gold-100 px-2.5 py-0.5 text-[11px] font-bold text-butter-d">
                      <ShieldCheck className="size-3.5" aria-hidden="true" />
                      Verified
                    </span>
                  )}
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-3 text-[12.5px] text-ink-2">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="size-3.5 text-leaf-600" aria-hidden="true" />
                    Serves {areaLabel || "Greater Manchester"}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Star className="size-3.5 text-gold-500" aria-hidden="true" />
                    {ratingCount > 0 ? `${ratingAvg.toFixed(1)} (${ratingCount})` : "New on Servyn"}
                  </span>
                  <span className="rounded-full bg-mint px-2.5 py-0.5 text-[11px] font-bold text-mint-d">
                    {bookingLabel}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Bio */}
          <div>
            <h4 className="font-serif text-[15px] font-semibold text-ink">About</h4>
            <p className="mt-1.5 whitespace-pre-line text-[13.5px] leading-[1.6] text-ink-2">
              {description.trim() || "No bio added yet."}
            </p>
          </div>

          {/* Gallery */}
          {galleryImages.length > 0 && (
            <div>
              <h4 className="font-serif text-[15px] font-semibold text-ink">Gallery</h4>
              <div className="mt-2 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {galleryImages.map((src, idx) => (
                  <div
                    key={idx}
                    className="aspect-square overflow-hidden rounded-md border border-line bg-surface-2"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- reason: gallery images are base64 data URLs (R2 CDN upgrade in U22) */}
                    <img
                      src={src}
                      alt={`Gallery preview ${idx + 1}`}
                      className="size-full object-cover"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Policies */}
          {policiesText.trim() && (
            <div className="rounded-md border border-line bg-surface-2 p-4">
              <h4 className="font-serif text-[14px] font-semibold text-ink">
                Booking &amp; cancellation policy
              </h4>
              <p className="mt-1 whitespace-pre-line text-[13px] leading-[1.55] text-ink-2">
                {policiesText}
              </p>
            </div>
          )}

          {/* Social links */}
          {activeSocials.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {activeSocials.map(([key, url]) => (
                <span
                  key={key}
                  className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface-2 px-3 py-1 text-[12px] font-medium text-ink-2 capitalize"
                >
                  <Globe className="size-3.5 text-leaf-600" aria-hidden="true" />
                  {key}: {url}
                </span>
              ))}
            </div>
          )}
        </div>

        <DialogFooter className="mt-5">
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="rounded-full bg-leaf-800 px-5 py-2 text-[13px] font-semibold text-cream transition-colors hover:bg-leaf-700"
          >
            Close preview
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
