"use client";
import * as React from "react";
import { Image as ImageIcon, Plus, Trash2, Upload } from "lucide-react";
import type { ProductImages } from "@servyn/shared";
import { uploadListingImage } from "@/components/seller/image-upload";
import { toast } from "@/lib/toast";

interface Props {
  value: ProductImages;
  onChange: (images: ProductImages) => void;
  maxImages?: number;
  purpose?: "product" | "storefront";
  itemLabel?: string;
  urlPlaceholder?: string;
  addLabel?: string;
  uploadLabel?: string;
  helpText?: string;
}

/**
 * Listing images field for seller forms (U23, upgraded U24): R2 upload first,
 * manual HTTPS URL entry as the fallback when image storage isn't configured.
 */
export function ProductImagesField({
  value,
  onChange,
  maxImages = 10,
  purpose = "product",
  itemLabel = "Image",
  urlPlaceholder = "https://cdn.example.com/product-image.jpg",
  addLabel = "Add image URL",
  uploadLabel = "Upload image",
  helpText,
}: Props) {
  const inputRef = React.useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = React.useState(false);

  function addImage() {
    if (value.length >= maxImages) return;
    onChange([...value, { url: "", alt: "" }]);
  }

  function removeImage(idx: number) {
    onChange(value.filter((_, i) => i !== idx));
  }

  function updateUrl(idx: number, url: string) {
    onChange(value.map((img, i) => (i === idx ? { ...img, url } : img)));
  }

  function updateAlt(idx: number, alt: string) {
    onChange(value.map((img, i) => (i === idx ? { ...img, alt } : img)));
  }

  async function handleFileChosen(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || uploading) return;
    setUploading(true);
    try {
      const result = await uploadListingImage(file, purpose);
      if (!result.ok) {
        toast(result.message);
        return;
      }
      if (value.length >= maxImages) {
        toast(`Up to ${maxImages} ${itemLabel.toLowerCase()}s.`);
        return;
      }
      onChange([...value, { url: result.url, alt: result.alt }]);
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="space-y-3">
      {value.map((img, idx) => (
        <div key={idx} className="flex gap-3">
          <div className="flex flex-1 flex-col gap-2">
            <input
              type="url"
              value={img.url}
              onChange={(e) => updateUrl(idx, e.target.value)}
              placeholder={urlPlaceholder}
              className="w-full rounded-sm border border-line-2 bg-surface-2 px-3 py-2 text-sm text-ink placeholder:text-mut focus:border-gold-500 focus:bg-surface focus:outline-none"
              aria-label={`${itemLabel} ${idx + 1} URL`}
            />
            {img.url && (
              <input
                type="text"
                value={img.alt ?? ""}
                onChange={(e) => updateAlt(idx, e.target.value)}
                placeholder="Alt text (optional)"
                maxLength={200}
                className="w-full rounded-sm border border-line-2 bg-surface-2 px-3 py-2 text-xs text-ink placeholder:text-mut focus:border-gold-500 focus:bg-surface focus:outline-none"
                aria-label={`${itemLabel} ${idx + 1} alt text`}
              />
            )}
          </div>
          {img.url && (
            <div className="relative size-14 shrink-0 overflow-hidden rounded-md border border-line">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={img.url}
                alt={img.alt ?? `${itemLabel} ${idx + 1}`}
                className="size-full object-cover"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).style.display = "none";
                }}
              />
            </div>
          )}
          <button
            type="button"
            onClick={() => removeImage(idx)}
            className="mt-1 flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full border border-line text-mut hover:border-danger hover:text-danger"
            aria-label={`Remove ${itemLabel.toLowerCase()} ${idx + 1}`}
          >
            <Trash2 className="size-3.5" />
          </button>
        </div>
      ))}
      {value.length < maxImages && (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={addImage}
            className="flex flex-1 items-center justify-center gap-2 rounded-lg border border-dashed border-line-2 bg-surface py-3 text-sm font-semibold text-mut transition-colors hover:border-leaf-400 hover:text-leaf-700"
          >
            <Plus className="size-4" />
            <ImageIcon className="size-4" />
            {addLabel}
          </button>
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={uploading}
            className="flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-line-2 bg-surface py-3 text-sm font-semibold text-mut transition-colors hover:border-leaf-400 hover:text-leaf-700 disabled:opacity-60"
          >
            <Upload className="size-4" />
            {uploading ? "Uploading…" : uploadLabel}
          </button>
          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(e) => void handleFileChosen(e)}
            aria-label={`Upload ${itemLabel.toLowerCase()}`}
          />
        </div>
      )}
      <p className="text-[11px] text-mut">
        {helpText ??
          `Up to ${maxImages} images. Upload uses Servyn image storage when configured; otherwise paste public HTTPS image URLs.`}
      </p>
    </div>
  );
}
