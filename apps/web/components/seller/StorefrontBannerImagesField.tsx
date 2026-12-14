"use client";
import type { ProductImages } from "@servyn/shared";
import { ProductImagesField } from "@/components/seller/ProductImagesField";

interface Props {
  value: ProductImages;
  onChange: (images: ProductImages) => void;
}

/** Storefront banner images — R2 upload first, HTTPS URL entry as fallback (U24). */
export function StorefrontBannerImagesField({ value, onChange }: Props) {
  return (
    <ProductImagesField
      value={value}
      onChange={onChange}
      maxImages={6}
      purpose="storefront"
      itemLabel="Banner image"
      urlPlaceholder="https://cdn.example.com/storefront-banner.jpg"
      addLabel="Add banner URL"
      uploadLabel="Upload banner image"
      helpText="Up to 6 banner images. Upload uses Servyn image storage when configured; otherwise paste a public HTTPS URL."
    />
  );
}
