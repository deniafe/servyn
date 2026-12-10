"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Camera, Globe, X } from "lucide-react";
import { updateVendorProfileAction } from "@/app/(vendor)/vendor/actions";
import { ProfilePreviewDialog } from "@/components/vendor/ProfilePreviewDialog";
import type { VendorProfile } from "@servyn/domain-catalog";
import type { CategoryNodeDto, LocationDto } from "@servyn/shared";

interface VendorProfileFormProps {
  vendor: VendorProfile;
  initialLocationSlug?: string;
}

export function VendorProfileForm({ vendor, initialLocationSlug = "" }: VendorProfileFormProps) {
  const router = useRouter();

  const [businessName, setBusinessName] = React.useState(vendor.businessName);
  const [description, setDescription] = React.useState(vendor.description ?? "");
  const [policiesText, setPoliciesText] = React.useState(vendor.policiesText ?? "");
  const [bookingModel, setBookingModel] = React.useState<"request" | "instant" | "quote">(
    vendor.bookingModel,
  );
  const [categoryId, setCategoryId] = React.useState<string>(vendor.categoryId ?? "");
  const [categories, setCategories] = React.useState<CategoryNodeDto[]>([]);
  const [categoriesLoading, setCategoriesLoading] = React.useState(true);

  const [instagram, setInstagram] = React.useState(vendor.socialLinks?.instagram ?? "");
  const [twitter, setTwitter] = React.useState(vendor.socialLinks?.twitter ?? "");
  const [tiktok, setTiktok] = React.useState(vendor.socialLinks?.tiktok ?? "");
  const [website, setWebsite] = React.useState(vendor.socialLinks?.website ?? "");

  const [galleryImages, setGalleryImages] = React.useState<string[]>(vendor.galleryImages ?? []);

  const [locations, setLocations] = React.useState<LocationDto[]>([]);
  const [locationSlug, setLocationSlug] = React.useState<string>(initialLocationSlug);
  const [locationLoading, setLocationLoading] = React.useState(true);

  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [saved, setSaved] = React.useState(false);

  React.useEffect(() => {
    void (async () => {
      try {
        const [locRes, catRes] = await Promise.all([
          fetch("/api/v1/locations"),
          fetch("/api/v1/categories?kind=service"),
        ]);
        const locData = (await locRes.json()) as {
          ok: boolean;
          data?: { locations: LocationDto[] };
        };
        const catData = (await catRes.json()) as {
          ok: boolean;
          data?: { categories: CategoryNodeDto[] };
        };
        if (locData.ok) {
          const areas = (locData.data?.locations ?? []).filter((l) => l.kind === "area");
          setLocations(areas);
          if (areas[0]) {
            setLocationSlug((prev) => prev || areas[0]!.slug);
          }
        }
        if (catData.ok) {
          setCategories(catData.data?.categories ?? []);
        }
      } catch {
        setError("Could not load categories and service areas. Please refresh the page.");
      } finally {
        setLocationLoading(false);
        setCategoriesLoading(false);
      }
    })();
  }, []);

  function resizeImageToDataUrl(file: File): Promise<string | null> {
    return new Promise((resolve) => {
      const url = URL.createObjectURL(file);
      const img = new window.Image();
      img.onload = () => {
        const maxPx = 900;
        const scale = Math.min(1, maxPx / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext("2d");
        const dataUrl = ctx ? canvas.toDataURL("image/jpeg", 0.8) : null;
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const rendered = canvas.toDataURL("image/jpeg", 0.8);
          URL.revokeObjectURL(url);
          resolve(rendered);
          return;
        }
        URL.revokeObjectURL(url);
        resolve(dataUrl);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        resolve(null);
      };
      img.src = url;
    });
  }

  async function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (files.length === 0) return;
    if (galleryImages.length + files.length > 4) {
      setError("Maximum 4 gallery photos.");
      return;
    }

    setError(null);
    const nextPhotos: string[] = [];
    for (const file of files) {
      if (!file.type.startsWith("image/")) {
        setError("Only image files (JPEG, PNG, WebP) can be uploaded.");
        return;
      }
      const dataUrl = await resizeImageToDataUrl(file);
      if (!dataUrl) {
        setError("Could not process one of the selected images.");
        return;
      }
      if (dataUrl.length > 480_000) {
        setError("Image is still too large after compression. Please choose a smaller photo.");
        return;
      }
      nextPhotos.push(dataUrl);
    }

    setGalleryImages((prev) => [...prev, ...nextPhotos].slice(0, 4));
  }

  function removeImage(index: number) {
    setGalleryImages((prev) => prev.filter((_, i) => i !== index));
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (businessName.trim().length < 2) {
      setError("Business name must be at least 2 characters.");
      return;
    }

    setSaving(true);
    setError(null);

    const socialLinks = {
      instagram: instagram.trim() || undefined,
      twitter: twitter.trim() || undefined,
      tiktok: tiktok.trim() || undefined,
      website: website.trim() || undefined,
    };
    // If all empty, pass null
    const hasLinks = Object.values(socialLinks).some(Boolean);

    const result = await updateVendorProfileAction({
      businessName: businessName.trim(),
      description: description.trim() || null,
      policiesText: policiesText.trim() || null,
      bookingModel,
      categoryId: categoryId || null,
      locationSlug: locationSlug || undefined,
      galleryImages: galleryImages.length > 0 ? galleryImages : null,
      socialLinks: hasLinks ? socialLinks : null,
    });

    if (!result.ok) {
      setError(result.error.message);
      setSaving(false);
      return;
    }

    setSaved(true);
    setSaving(false);
    router.refresh();
  }

  return (
    <form onSubmit={(e) => void handleSave(e)} className="space-y-8">
      {/* Business name */}
      <div className="space-y-1.5">
        <label htmlFor="vp-name" className="block text-[13px] font-semibold text-ink-2">
          Business name <span className="text-danger">*</span>
        </label>
        <input
          id="vp-name"
          type="text"
          required
          minLength={2}
          maxLength={80}
          value={businessName}
          onChange={(e) => setBusinessName(e.target.value)}
          className="w-full rounded-md border-[1.5px] border-line-2 bg-surface-2 px-3.5 py-2.5 text-[14px] text-ink placeholder:text-mut focus:border-gold-500 focus:bg-surface focus:outline-none"
        />
      </div>

      {/* Description */}
      <div className="space-y-1.5">
        <label htmlFor="vp-desc" className="block text-[13px] font-semibold text-ink-2">
          Bio / description
        </label>
        <textarea
          id="vp-desc"
          rows={4}
          maxLength={1000}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Tell customers about your business, your experience, and what makes you special…"
          className="w-full resize-none rounded-md border-[1.5px] border-line-2 bg-surface-2 px-3.5 py-2.5 text-[14px] text-ink placeholder:text-mut focus:border-gold-500 focus:bg-surface focus:outline-none"
        />
        <p className="text-[11.5px] text-mut">{description.length}/1000</p>
      </div>

      {/* Gallery images */}
      <div className="space-y-2">
        <span className="block text-[13px] font-semibold text-ink-2">Gallery photos (up to 4)</span>
        <div className="flex flex-wrap gap-3">
          {galleryImages.map((src, i) => (
            <div key={i} className="relative size-20 rounded-lg overflow-hidden border border-line">
              {/* eslint-disable-next-line @next/next/no-img-element -- reason: gallery images are base64 data URLs (R2 CDN upgrade in U22) */}
              <img src={src} alt={`Gallery photo ${i + 1}`} className="size-full object-cover" />
              <button
                type="button"
                onClick={() => removeImage(i)}
                className="absolute right-1 top-1 flex size-5 items-center justify-center rounded-full bg-leaf-900/70 text-cream transition-opacity hover:bg-leaf-900"
                aria-label={`Remove photo ${i + 1}`}
              >
                <X className="size-3" strokeWidth={2} aria-hidden="true" />
              </button>
            </div>
          ))}
          {galleryImages.length < 4 && (
            <label className="flex size-20 cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-line-2 bg-surface-2 text-mut transition-colors hover:border-gold-500 hover:text-ink">
              <span className="text-[22px] font-light leading-none">+</span>
              <span className="mt-0.5 text-[10px]">Add photo</span>
              <input
                type="file"
                accept="image/*"
                multiple
                onChange={(e) => {
                  void handleImageUpload(e);
                }}
                className="sr-only"
              />
            </label>
          )}
        </div>
        <p className="text-[11.5px] text-mut">
          Photos show on your public profile. JPEG/PNG, max 400 KB each.
        </p>
      </div>

      {/* Primary category */}
      <div className="space-y-2">
        <label htmlFor="vp-category" className="block text-[13px] font-semibold text-ink-2">
          Primary category
        </label>
        {categoriesLoading ? (
          <div className="h-10 animate-pulse rounded-md bg-surface-2" />
        ) : (
          <select
            id="vp-category"
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className="w-full rounded-md border-[1.5px] border-line-2 bg-surface-2 px-3.5 py-2.5 text-[14px] font-medium text-ink focus:border-gold-500 focus:bg-surface focus:outline-none"
          >
            <option value="">Select primary category…</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Service area */}
      <div className="space-y-2">
        <label htmlFor="vp-area" className="block text-[13px] font-semibold text-ink-2">
          Primary service area
        </label>
        {locationLoading ? (
          <div className="h-10 animate-pulse rounded-md bg-surface-2" />
        ) : (
          <select
            id="vp-area"
            value={locationSlug}
            onChange={(e) => setLocationSlug(e.target.value)}
            className="w-full rounded-md border-[1.5px] border-line-2 bg-surface-2 px-3.5 py-2.5 text-[14px] font-medium text-ink focus:border-gold-500 focus:bg-surface focus:outline-none"
          >
            {locations.map((loc) => (
              <option key={loc.id} value={loc.slug}>
                {loc.name}
              </option>
            ))}
            {locations.length === 0 && <option value="">Greater Manchester</option>}
          </select>
        )}
        <p className="text-[11.5px] text-mut">
          Customers see your area name only — never your street address or exact coordinates.
        </p>
      </div>

      {/* Booking model */}
      <div className="space-y-2">
        <span className="block text-[13px] font-semibold text-ink-2">Default booking model</span>
        <div className="grid gap-2 sm:grid-cols-3">
          {[
            {
              id: "request" as const,
              label: "Request & accept",
              desc: "Review requests before confirming.",
            },
            {
              id: "instant" as const,
              label: "Instant booking",
              desc: "Customers book immediately.",
            },
            { id: "quote" as const, label: "Quote only", desc: "Send a custom price first." },
          ].map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setBookingModel(m.id)}
              className={`rounded-md border p-3 text-left transition-colors ${
                bookingModel === m.id
                  ? "border-gold-500 bg-gold-50"
                  : "border-line bg-surface-2 hover:border-line-2"
              }`}
            >
              <p className="text-[13px] font-semibold text-ink">{m.label}</p>
              <p className="mt-0.5 text-[11.5px] text-mut">{m.desc}</p>
            </button>
          ))}
        </div>
      </div>

      {/* Cancellation policy */}
      <div className="space-y-1.5">
        <label htmlFor="vp-policies" className="block text-[13px] font-semibold text-ink-2">
          Cancellation & booking policy (optional)
        </label>
        <textarea
          id="vp-policies"
          rows={3}
          maxLength={2000}
          value={policiesText}
          onChange={(e) => setPoliciesText(e.target.value)}
          placeholder="Any specific conditions, requirements, or policies customers should know about before booking…"
          className="w-full resize-none rounded-md border-[1.5px] border-line-2 bg-surface-2 px-3.5 py-2.5 text-[14px] text-ink placeholder:text-mut focus:border-gold-500 focus:bg-surface focus:outline-none"
        />
      </div>

      {/* Social links */}
      <div className="space-y-3">
        <span className="block text-[13px] font-semibold text-ink-2">Social links (optional)</span>
        <div className="space-y-2.5">
          {[
            {
              id: "instagram",
              icon: Camera,
              label: "Instagram",
              value: instagram,
              setter: setInstagram,
              placeholder: "https://instagram.com/yourbusiness",
            },
            {
              id: "twitter",
              icon: X,
              label: "X / Twitter",
              value: twitter,
              setter: setTwitter,
              placeholder: "https://x.com/yourbusiness",
            },
            {
              id: "tiktok",
              icon: null,
              label: "TikTok",
              value: tiktok,
              setter: setTiktok,
              placeholder: "https://tiktok.com/@yourbusiness",
            },
            {
              id: "website",
              icon: Globe,
              label: "Website",
              value: website,
              setter: setWebsite,
              placeholder: "https://yourbusiness.com",
            },
          ].map(({ id, icon: Icon, label, value, setter, placeholder }) => (
            <div key={id} className="flex items-center gap-2">
              {Icon ? (
                <Icon className="size-4 shrink-0 text-mut" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <span className="size-4 shrink-0 text-center text-[12px] font-bold text-mut">
                  T
                </span>
              )}
              <input
                type="url"
                id={`vp-${id}`}
                value={value}
                onChange={(e) => setter(e.target.value)}
                placeholder={placeholder}
                className="w-full rounded-md border-[1.5px] border-line-2 bg-surface-2 px-3 py-2 text-[13.5px] text-ink placeholder:text-mut focus:border-gold-500 focus:bg-surface focus:outline-none"
                aria-label={label}
              />
            </div>
          ))}
        </div>
      </div>

      {/* Error / success */}
      {error && (
        <p
          role="alert"
          className="rounded-md bg-blush px-3 py-2 text-[13px] font-medium text-blush-d"
        >
          {error}
        </p>
      )}
      {saved && (
        <p
          role="status"
          className="rounded-md bg-mint px-3 py-2 text-[13px] font-medium text-mint-d"
        >
          Profile saved successfully.
        </p>
      )}

      {/* Submit */}
      <div className="flex flex-wrap items-center gap-3 border-t border-line pt-6">
        <button
          type="submit"
          disabled={saving}
          className="rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-6 py-2.5 text-[13.5px] font-semibold text-gold-ink shadow-gold transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          {saving ? "Saving…" : "Save profile"}
        </button>
        <ProfilePreviewDialog
          businessName={businessName}
          description={description}
          policiesText={policiesText}
          areaLabel={locations.find((l) => l.slug === locationSlug)?.name ?? "Greater Manchester"}
          bookingModel={bookingModel}
          galleryImages={galleryImages}
          socialLinks={{
            instagram: instagram.trim() || undefined,
            twitter: twitter.trim() || undefined,
            tiktok: tiktok.trim() || undefined,
            website: website.trim() || undefined,
          }}
          ratingAvg={vendor.ratingAvg}
          ratingCount={vendor.ratingCount}
          verified={vendor.verificationStatus === "verified"}
        />
      </div>
    </form>
  );
}
