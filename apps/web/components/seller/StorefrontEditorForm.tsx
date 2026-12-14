"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { ExternalLink } from "lucide-react";
import type { ProductImages, SellerStorefrontInput } from "@servyn/shared";
import { StorefrontUpdateInputSchema } from "@servyn/shared";
import { StorefrontBannerImagesField } from "@/components/seller/StorefrontBannerImagesField";
import { toast } from "@/lib/toast";

export interface StorefrontEditorFormProps {
  storefrontSlug: string;
  initialStorefrontName: string;
  initialDescription: string;
  initialStorefront: {
    bannerImages: ProductImages;
    returnsPolicy: string;
    deliveryNote: string;
    dispatchDays: number | null;
  };
}

type FormErrors = Partial<Record<
  "businessName" | "description" | "returnsPolicy" | "deliveryNote" | "dispatchDays" | "root",
  string
>>;

/** Seller storefront editor (U24). Patches businessName/description + the storefront jsonb. */
export function StorefrontEditorForm({
  storefrontSlug,
  initialStorefrontName,
  initialDescription,
  initialStorefront,
}: StorefrontEditorFormProps) {
  const router = useRouter();
  const [businessName, setBusinessName] = React.useState(initialStorefrontName);
  const [description, setDescription] = React.useState(initialDescription);
  const [bannerImages, setBannerImages] = React.useState<ProductImages>(
    initialStorefront.bannerImages,
  );
  const [returnsPolicy, setReturnsPolicy] = React.useState(initialStorefront.returnsPolicy);
  const [deliveryNote, setDeliveryNote] = React.useState(initialStorefront.deliveryNote);
  const [dispatchDays, setDispatchDays] = React.useState(
    initialStorefront.dispatchDays === null ? "" : String(initialStorefront.dispatchDays),
  );
  const [submitting, setSubmitting] = React.useState(false);
  const [errors, setErrors] = React.useState<FormErrors>({});

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrors({});
    const cleanedBanners = bannerImages.filter((img) => img.url.trim().length > 0);
    const dispatchDaysNum = dispatchDays === "" ? null : parseInt(dispatchDays, 10);
    const storefront: SellerStorefrontInput = {
      bannerImages: cleanedBanners,
      returnsPolicy: returnsPolicy.trim() || null,
      deliveryNote: deliveryNote.trim() || null,
      dispatchDays: dispatchDaysNum !== null && !isNaN(dispatchDaysNum) ? dispatchDaysNum : null,
    };
    const parsed = StorefrontUpdateInputSchema.safeParse({
      businessName: businessName.trim(),
      description: description.trim() || null,
      storefront,
    });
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
      const res = await fetch("/api/v1/vendor/storefront", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        error?: { message?: string };
      } | null;
      if (!res.ok || !json?.ok) {
        setErrors({ root: json?.error?.message ?? "Something went wrong. Please try again." });
        return;
      }
      toast("Storefront saved.");
      router.refresh();
    } catch {
      setErrors({ root: "Network error. Please check your connection and try again." });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-6">
      {errors.root && (
        <div
          role="alert"
          className="rounded-lg border border-blush-d/20 bg-blush px-4 py-3 text-sm font-semibold text-blush-d"
        >
          {errors.root}
        </div>
      )}

      <div className="space-y-1.5">
        <label htmlFor="storefront-name" className="block text-xs font-semibold text-ink-2">
          Storefront name <span className="text-danger" aria-hidden="true">*</span>
        </label>
        <input
          id="storefront-name"
          type="text"
          required
          minLength={2}
          maxLength={100}
          value={businessName}
          onChange={(e) => setBusinessName(e.target.value)}
          className="w-full rounded-sm border border-line-2 bg-surface-2 px-3.5 py-2.5 text-sm text-ink focus:border-gold-500 focus:bg-surface focus:outline-none"
        />
        {errors.businessName && (
          <p className="text-[11px] text-danger">{errors.businessName}</p>
        )}
      </div>

      <div className="space-y-1.5">
        <label htmlFor="storefront-description" className="block text-xs font-semibold text-ink-2">
          About your storefront <span className="text-[11px] font-normal text-mut">(optional)</span>
        </label>
        <textarea
          id="storefront-description"
          rows={3}
          maxLength={500}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Where you source from, what you specialise in..."
          className="w-full rounded-sm border border-line-2 bg-surface-2 px-3.5 py-2.5 text-sm text-ink placeholder:text-mut focus:border-gold-500 focus:bg-surface focus:outline-none"
        />
        <p className="text-right text-[11px] text-mut">{description.length}/500</p>
      </div>

      <div className="space-y-1.5">
        <span className="block text-xs font-semibold text-ink-2">
          Banner images <span className="text-[11px] font-normal text-mut">(optional — up to 6)</span>
        </span>
        <StorefrontBannerImagesField value={bannerImages} onChange={setBannerImages} />
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label htmlFor="storefront-dispatch" className="block text-xs font-semibold text-ink-2">
            Dispatch time (working days)
          </label>
          <select
            id="storefront-dispatch"
            value={dispatchDays}
            onChange={(e) => setDispatchDays(e.target.value)}
            className="w-full rounded-sm border border-line-2 bg-surface-2 px-3.5 py-2.5 text-sm font-medium text-ink focus:border-gold-500 focus:bg-surface focus:outline-none"
          >
            <option value="">Not set</option>
            {Array.from({ length: 10 }, (_, i) => i + 1).map((days) => (
              <option key={days} value={days}>
                Within {days} working day{days === 1 ? "" : "s"}
              </option>
            ))}
          </select>
          {errors.dispatchDays && (
            <p className="text-[11px] text-danger">{errors.dispatchDays}</p>
          )}
        </div>
        <div className="space-y-1.5">
          <label htmlFor="storefront-delivery-note" className="block text-xs font-semibold text-ink-2">
            Delivery note <span className="text-[11px] font-normal text-mut">(optional)</span>
          </label>
          <input
            id="storefront-delivery-note"
            type="text"
            maxLength={500}
            value={deliveryNote ?? ""}
            onChange={(e) => setDeliveryNote(e.target.value)}
            placeholder="e.g. Ships UK-wide; Manchester same-day dispatch"
            className="w-full rounded-sm border border-line-2 bg-surface-2 px-3.5 py-2.5 text-sm text-ink placeholder:text-mut focus:border-gold-500 focus:bg-surface focus:outline-none"
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <label htmlFor="storefront-returns" className="block text-xs font-semibold text-ink-2">
          Returns policy <span className="text-[11px] font-normal text-mut">(optional)</span>
        </label>
        <textarea
          id="storefront-returns"
          rows={4}
          maxLength={2000}
          value={returnsPolicy ?? ""}
          onChange={(e) => setReturnsPolicy(e.target.value)}
          placeholder="Your returns window and conditions, shown on your storefront and product pages."
          className="w-full rounded-sm border border-line-2 bg-surface-2 px-3.5 py-2.5 text-sm text-ink placeholder:text-mut focus:border-gold-500 focus:bg-surface focus:outline-none"
        />
        <p className="text-right text-[11px] text-mut">{(returnsPolicy ?? "").length}/2000</p>
        <p className="text-[11px] text-mut">
          Anything you write here sits alongside the Servyn returns &amp; delivery
          policy — it cannot override it.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
        <a
          href={`/sellers/${encodeURIComponent(storefrontSlug)}`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-leaf-700 underline-offset-4 hover:underline"
        >
          <ExternalLink className="size-3.5" aria-hidden="true" />
          View public storefront
        </a>
        <div className="flex gap-3">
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
            {submitting ? "Saving…" : "Save storefront"}
          </button>
        </div>
      </div>
    </form>
  );
}
