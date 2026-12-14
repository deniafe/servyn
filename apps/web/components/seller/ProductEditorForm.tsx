"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Layers } from "lucide-react";
import type {
  CreateProductInput,
  ProductBulkOptions,
  ProductDto,
  ProductImages,
  UpdateProductInput,
} from "@servyn/shared";
import { CreateProductInputSchema, UpdateProductInputSchema } from "@servyn/shared";
import { BulkTiersSheet } from "./BulkTiersSheet";
import { ProductImagesField } from "./ProductImagesField";

/** Minimal category shape required by the form — avoids branded ID/icon-union constraints. */
export interface ProductCategoryOption {
  id: string;
  name: string;
  kind: "service" | "product";
  active: boolean;
}

interface Props {
  categories: ProductCategoryOption[];
  initialValues?: ProductDto;
}

type FormErrors = Partial<Record<keyof CreateProductInput | "root", string>>;

export function ProductEditorForm({ categories, initialValues }: Props) {
  const router = useRouter();
  const isEdit = !!initialValues;

  const [categoryId, setCategoryId] = React.useState(initialValues?.categoryId ?? "");
  const [title, setTitle] = React.useState(initialValues?.title ?? "");
  const [description, setDescription] = React.useState(initialValues?.description ?? "");
  const [priceGBP, setPriceGBP] = React.useState(
    initialValues ? (initialValues.priceMinor / 100).toFixed(2) : "",
  );
  const [stock, setStock] = React.useState(
    initialValues ? String(initialValues.stock) : "",
  );
  const [bulkOptions, setBulkOptions] = React.useState<ProductBulkOptions>(
    initialValues?.bulkOptions ?? [],
  );
  const [images, setImages] = React.useState<ProductImages>(
    initialValues?.images ?? [],
  );
  const [bulkSheetOpen, setBulkSheetOpen] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [errors, setErrors] = React.useState<FormErrors>({});

  const productCategories = categories.filter((c) => c.kind === "product" && c.active);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrors({});

    const priceMinor = Math.round((parseFloat(priceGBP) || 0) * 100);
    const stockNum = parseInt(stock, 10);

    const trimmedDesc = description.trim();
    const cleanedImages = images.filter((img) => img.url.trim().length > 0);

    const parsed = isEdit
      ? UpdateProductInputSchema.safeParse({
          categoryId,
          title: title.trim(),
          description: trimmedDesc || null,
          priceMinor,
          stock: isNaN(stockNum) ? 0 : stockNum,
          bulkOptions: bulkOptions.length > 0 ? bulkOptions : null,
          images: cleanedImages,
        } satisfies UpdateProductInput)
      : CreateProductInputSchema.safeParse({
          categoryId,
          title: title.trim(),
          description: trimmedDesc || undefined,
          priceMinor,
          stock: isNaN(stockNum) ? 0 : stockNum,
          bulkOptions: bulkOptions.length > 0 ? bulkOptions : undefined,
          images: cleanedImages,
        } satisfies CreateProductInput);

    if (!parsed.success) {
      const fieldErrors = parsed.error.flatten().fieldErrors;
      const mapped: FormErrors = {};
      for (const [key, msgs] of Object.entries(fieldErrors)) {
        const msg = Array.isArray(msgs) ? msgs[0] : undefined;
        if (msg) mapped[key as keyof FormErrors] = msg;
      }
      setErrors(mapped);
      return;
    }

    setSubmitting(true);
    try {
      const url = isEdit
        ? `/api/v1/vendor/products/${initialValues.id}`
        : "/api/v1/vendor/products";
      const method = isEdit ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });

      const json = (await res.json().catch(() => null)) as {
        ok: boolean;
        error?: { message?: string };
      } | null;

      if (!res.ok || !json?.ok) {
        setErrors({ root: json?.error?.message ?? "Something went wrong. Please try again." });
        return;
      }

      router.push("/seller/products");
      router.refresh();
    } catch {
      setErrors({ root: "Network error. Please check your connection and try again." });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-6">
        {errors.root && (
          <div
            role="alert"
            className="rounded-lg border border-blush-d/20 bg-blush px-4 py-3 text-sm font-semibold text-blush-d"
          >
            {errors.root}
          </div>
        )}

        {/* Title + Category */}
        <div className="grid gap-5 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="product-title" className="block text-xs font-semibold text-ink-2">
              Product title <span className="text-danger" aria-hidden="true">*</span>
            </label>
            <input
              id="product-title"
              type="text"
              required
              minLength={2}
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Aged Plantain Flour · 2kg"
              className="w-full rounded-sm border border-line-2 bg-surface-2 px-3.5 py-2.5 text-sm text-ink placeholder:text-mut focus:border-gold-500 focus:bg-surface focus:outline-none"
            />
            {errors.title && <p className="text-[11px] text-danger">{errors.title}</p>}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="product-category" className="block text-xs font-semibold text-ink-2">
              Category <span className="text-danger" aria-hidden="true">*</span>
            </label>
            <select
              id="product-category"
              required
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="w-full rounded-sm border border-line-2 bg-surface-2 px-3.5 py-2.5 text-sm font-medium text-ink focus:border-gold-500 focus:bg-surface focus:outline-none"
            >
              <option value="" disabled>
                Select a category
              </option>
              {productCategories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
            {errors.categoryId && <p className="text-[11px] text-danger">{errors.categoryId}</p>}
          </div>
        </div>

        {/* Description */}
        <div className="space-y-1.5">
          <label htmlFor="product-description" className="block text-xs font-semibold text-ink-2">
            Description <span className="text-[11px] font-normal text-mut">(optional)</span>
          </label>
          <textarea
            id="product-description"
            rows={4}
            maxLength={2000}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe your product — sourcing, quality, uses..."
            className="w-full rounded-sm border border-line-2 bg-surface-2 px-3.5 py-2.5 text-sm text-ink placeholder:text-mut focus:border-gold-500 focus:bg-surface focus:outline-none"
          />
          <p className="text-right text-[11px] text-mut">{description.length}/2000</p>
        </div>

        {/* Price + Stock */}
        <div className="grid gap-5 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="product-price" className="block text-xs font-semibold text-ink-2">
              Retail price (£) <span className="text-danger" aria-hidden="true">*</span>
            </label>
            <input
              id="product-price"
              type="number"
              required
              min={0.01}
              step={0.01}
              value={priceGBP}
              onChange={(e) => setPriceGBP(e.target.value)}
              placeholder="12.00"
              className="w-full rounded-sm border border-line-2 bg-surface-2 px-3.5 py-2.5 text-sm text-ink placeholder:text-mut focus:border-gold-500 focus:bg-surface focus:outline-none"
            />
            {errors.priceMinor && <p className="text-[11px] text-danger">{errors.priceMinor}</p>}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="product-stock" className="block text-xs font-semibold text-ink-2">
              Stock <span className="text-danger" aria-hidden="true">*</span>
            </label>
            <input
              id="product-stock"
              type="number"
              required
              min={0}
              step={1}
              value={stock}
              onChange={(e) => setStock(e.target.value)}
              placeholder="40"
              className="w-full rounded-sm border border-line-2 bg-surface-2 px-3.5 py-2.5 text-sm text-ink placeholder:text-mut focus:border-gold-500 focus:bg-surface focus:outline-none"
            />
            {errors.stock && <p className="text-[11px] text-danger">{errors.stock}</p>}
          </div>
        </div>

        {/* Bulk tiers */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-ink-2">
              Bulk pricing tiers{" "}
              <span className="text-[11px] font-normal text-mut">(optional — up to 5)</span>
            </span>
            <button
              type="button"
              onClick={() => setBulkSheetOpen(true)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-line-2 px-3 py-1.5 text-xs font-semibold text-ink-2 hover:border-leaf-500 hover:bg-leaf-50"
            >
              <Layers className="size-3.5" aria-hidden="true" />
              {bulkOptions.length > 0 ? `${bulkOptions.length} tier${bulkOptions.length > 1 ? "s" : ""} set` : "Add bulk tiers"}
            </button>
          </div>
          {bulkOptions.length > 0 && (
            <ul className="space-y-1">
              {bulkOptions.map((tier, i) => (
                <li key={i} className="text-xs text-mut">
                  {tier.minQty}+ units → £{(tier.priceMinor / 100).toFixed(2)}
                  {tier.label ? ` (${tier.label})` : ""}
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Images */}
        <div className="space-y-1.5">
          <span className="block text-xs font-semibold text-ink-2">
            Images{" "}
            <span className="text-[11px] font-normal text-mut">(optional — up to 10 URLs)</span>
          </span>
          <ProductImagesField value={images} onChange={setImages} />
        </div>

        {/* Submit */}
        <div className="flex justify-end gap-3 border-t border-line pt-4">
          <button
            type="button"
            onClick={() => router.back()}
            disabled={submitting}
            className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-line-2 px-5 py-2.5 text-sm font-semibold text-ink-2 hover:border-leaf-500 hover:bg-leaf-50 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-6 py-2.5 text-sm font-semibold text-gold-ink shadow-gold transition-all hover:brightness-105 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? "Saving…" : isEdit ? "Save changes" : "Create product"}
          </button>
        </div>
      </form>

      <BulkTiersSheet
        key={bulkSheetOpen ? "open" : "closed"}
        open={bulkSheetOpen}
        onOpenChange={setBulkSheetOpen}
        value={bulkOptions}
        onChange={setBulkOptions}
      />
    </>
  );
}
