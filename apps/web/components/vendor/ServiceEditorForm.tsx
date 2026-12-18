"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Clock, PoundSterling } from "lucide-react";
import { z } from "zod";
import { createServiceAction, updateServiceAction } from "@/app/(vendor)/vendor/actions";
import type { VendorService } from "@servyn/domain-catalog";
import type { CategoryNodeDto, ServiceAddOnDto } from "@servyn/shared";
import { AddOnsSheet } from "@/components/vendor/AddOnsSheet";
import { PriceGuidancePopover } from "@/components/vendor/PriceGuidancePopover";
import { PublishStatusDialog } from "@/components/vendor/PublishStatusDialog";
import { DeleteServiceDialog } from "@/components/vendor/DeleteServiceDialog";

interface ServiceEditorFormProps {
  mode: "create" | "edit";
  service?: VendorService;
  defaultCategoryId?: string;
  defaultBookingModel?: "request" | "instant" | "quote";
}

const DURATION_OPTIONS = [15, 30, 45, 60, 90, 120, 150, 180, 240, 300, 360, 420, 480] as const;

const ServiceEditorClientSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(2, "Please enter a service title (at least 2 characters).")
      .max(120),
    description: z.string().trim().max(2000).optional(),
    categoryId: z.string().min(1, "Please select a category."),
    durationMinutes: z.number().int().min(15).max(480),
    priceMinor: z
      .number()
      .int()
      .min(100, "Please enter a price of at least £1.00.")
      .max(5_000_000, "Price must be £50,000 or less."),
    depositMinor: z.number().int().min(0).max(5_000_000).nullable(),
    bookingModel: z.enum(["request", "instant", "quote"]),
  })
  .refine((v) => v.depositMinor === null || v.depositMinor <= v.priceMinor, {
    message: "Deposit cannot exceed the service price.",
    path: ["depositMinor"],
  });

function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}min`;
}

export function ServiceEditorForm({
  mode,
  service,
  defaultCategoryId,
  defaultBookingModel = "request",
}: ServiceEditorFormProps) {
  const router = useRouter();

  const [title, setTitle] = React.useState(service?.title ?? "");
  const [description, setDescription] = React.useState(service?.description ?? "");
  const [durationMinutes, setDurationMinutes] = React.useState(service?.durationMinutes ?? 60);
  const [priceGBP, setPriceGBP] = React.useState(
    service ? (service.price.amountMinor / 100).toFixed(2) : "45.00",
  );
  const [depositGBP, setDepositGBP] = React.useState(
    service?.depositMinor != null ? (service.depositMinor / 100).toFixed(2) : "",
  );
  const [bookingModel, setBookingModel] = React.useState<"request" | "instant" | "quote">(
    service?.bookingModel ?? defaultBookingModel,
  );
  const [categoryId, setCategoryId] = React.useState(
    service?.categoryId ?? defaultCategoryId ?? "",
  );
  const [addOns, setAddOns] = React.useState<ServiceAddOnDto[]>(service?.addOns ?? []);
  const [categories, setCategories] = React.useState<CategoryNodeDto[]>([]);
  const [loadingCats, setLoadingCats] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [success, setSuccess] = React.useState(false);

  React.useEffect(() => {
    void (async () => {
      try {
        const res = await fetch("/api/v1/categories?kind=service");
        const data = (await res.json()) as {
          ok: boolean;
          data?: { categories: CategoryNodeDto[] };
        };
        if (data.ok) {
          const cats = data.data?.categories ?? [];
          setCategories(cats);
          const firstCat = cats[0];
          if (firstCat) {
            setCategoryId((prev) => prev || firstCat.id);
          }
        }
      } catch {
        setError("Could not load categories. Please refresh the page.");
      } finally {
        setLoadingCats(false);
      }
    })();
  }, []);

  const selectedCategory =
    categories.find((c) => c.id === categoryId) ??
    categories.flatMap((c) => c.children ?? []).find((c) => c.id === categoryId);

  async function handleSave(publish: boolean) {
    const parsedPrice = Number.parseFloat(priceGBP);
    const priceMinor = Number.isFinite(parsedPrice) ? Math.round(parsedPrice * 100) : Number.NaN;

    let depositMinor: number | null = null;
    if (depositGBP.trim() !== "") {
      const parsedDeposit = Number.parseFloat(depositGBP);
      if (!Number.isFinite(parsedDeposit) || parsedDeposit < 0) {
        setError("Please enter a valid deposit amount (or leave blank).");
        return;
      }
      depositMinor = Math.round(parsedDeposit * 100);
    }

    const validated = ServiceEditorClientSchema.safeParse({
      title,
      description: description.trim() || undefined,
      categoryId,
      durationMinutes,
      priceMinor,
      depositMinor,
      bookingModel,
    });
    if (!validated.success) {
      setError(validated.error.issues[0]?.message ?? "Please check your service details.");
      return;
    }

    setSaving(true);
    setError(null);

    try {
      let result;
      if (mode === "create") {
        result = await createServiceAction({
          title: validated.data.title,
          description: validated.data.description,
          durationMinutes: validated.data.durationMinutes,
          priceMinor: validated.data.priceMinor,
          depositMinor: validated.data.depositMinor,
          bookingModel: validated.data.bookingModel,
          categoryId: validated.data.categoryId,
          addOns: addOns.length > 0 ? addOns : null,
          publish,
        });
      } else {
        result = await updateServiceAction(service!.id as string, {
          title: validated.data.title,
          description: validated.data.description,
          durationMinutes: validated.data.durationMinutes,
          priceMinor: validated.data.priceMinor,
          depositMinor: validated.data.depositMinor,
          bookingModel: validated.data.bookingModel,
          categoryId: validated.data.categoryId,
          addOns: addOns.length > 0 ? addOns : null,
        });
      }

      if (!result.ok) {
        setError(result.error.message);
        setSaving(false);
        return;
      }

      const newService = result.data;

      // Publish if requested in edit mode
      if (mode === "edit" && publish && newService.listingStatus !== "active") {
        const { setServiceStatusAction } = await import("@/app/(vendor)/vendor/actions");
        const pubResult = await setServiceStatusAction(newService.id as string, "active");
        if (!pubResult.ok) {
          setError(pubResult.error.message);
          setSaving(false);
          return;
        }
      }

      setSuccess(true);
      router.push("/vendor/services");
      router.refresh();
    } catch {
      setError("Something went wrong. Please try again.");
      setSaving(false);
    }
  }

  return (
    <div className="space-y-8">
      {/* Title */}
      <div className="space-y-1.5">
        <label htmlFor="svc-title" className="block text-[13px] font-semibold text-ink-2">
          Service title <span className="text-danger">*</span>
        </label>
        <input
          id="svc-title"
          type="text"
          required
          minLength={2}
          maxLength={120}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g. Full head box braids"
          className="w-full rounded-md border-[1.5px] border-line-2 bg-surface-2 px-3.5 py-2.5 text-[14px] text-ink placeholder:text-mut focus:border-gold-500 focus:bg-surface focus:outline-none"
        />
      </div>

      {/* Description */}
      <div className="space-y-1.5">
        <label htmlFor="svc-desc" className="block text-[13px] font-semibold text-ink-2">
          Description
        </label>
        <textarea
          id="svc-desc"
          rows={4}
          maxLength={2000}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Describe what's included, any requirements, and what customers can expect…"
          className="w-full resize-none rounded-md border-[1.5px] border-line-2 bg-surface-2 px-3.5 py-2.5 text-[14px] text-ink placeholder:text-mut focus:border-gold-500 focus:bg-surface focus:outline-none"
        />
        <p className="text-[11.5px] text-mut">{description.length}/2000</p>
      </div>

      {/* Category */}
      <div className="space-y-1.5">
        <label htmlFor="svc-category" className="block text-[13px] font-semibold text-ink-2">
          Category <span className="text-danger">*</span>
        </label>
        {loadingCats ? (
          <div className="h-10 animate-pulse rounded-md bg-surface-2" />
        ) : (
          <select
            id="svc-category"
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className="w-full rounded-md border-[1.5px] border-line-2 bg-surface-2 px-3.5 py-2.5 text-[14px] font-medium text-ink focus:border-gold-500 focus:bg-surface focus:outline-none"
          >
            {categories.map((cat) =>
              cat.children && cat.children.length > 0 ? (
                <optgroup key={cat.id} label={cat.name}>
                  <option value={cat.id}>{cat.name} (General)</option>
                  {cat.children.map((child) => (
                    <option key={child.id} value={child.id}>
                      {child.name}
                    </option>
                  ))}
                </optgroup>
              ) : (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ),
            )}
          </select>
        )}
      </div>

      {/* Duration + Price */}
      <div className="grid gap-5 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label htmlFor="svc-duration" className="block text-[13px] font-semibold text-ink-2">
            <Clock
              className="mb-0.5 mr-1 inline size-3.5 text-gold-600"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            Duration <span className="text-danger">*</span>
          </label>
          <select
            id="svc-duration"
            value={durationMinutes}
            onChange={(e) => setDurationMinutes(Number(e.target.value))}
            className="w-full rounded-md border-[1.5px] border-line-2 bg-surface-2 px-3.5 py-2.5 text-[14px] font-medium text-ink focus:border-gold-500 focus:bg-surface focus:outline-none"
          >
            {DURATION_OPTIONS.map((d) => (
              <option key={d} value={d}>
                {formatDuration(d)}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label htmlFor="svc-price" className="block text-[13px] font-semibold text-ink-2">
              <PoundSterling
                className="mb-0.5 mr-1 inline size-3.5 text-gold-600"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              Price <span className="text-danger">*</span>
            </label>
            <PriceGuidancePopover categorySlug={selectedCategory?.slug} />
          </div>
          <div className="relative">
            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[14px] font-semibold text-ink-2">
              £
            </span>
            <input
              id="svc-price"
              type="number"
              min="1"
              max="50000"
              step="0.01"
              value={priceGBP}
              onChange={(e) => setPriceGBP(e.target.value)}
              className="w-full rounded-md border-[1.5px] border-line-2 bg-surface-2 pl-7 pr-3.5 py-2.5 text-[14px] text-ink focus:border-gold-500 focus:bg-surface focus:outline-none"
            />
          </div>
        </div>
      </div>

      <div className="space-y-1.5">
        <label htmlFor="svc-deposit" className="block text-[13px] font-semibold text-ink-2">
          Optional deposit (£)
        </label>
        <div className="relative max-w-[240px]">
          <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[14px] font-semibold text-ink-2">
            £
          </span>
          <input
            id="svc-deposit"
            type="number"
            min="0"
            max="50000"
            step="0.01"
            placeholder="0.00"
            value={depositGBP}
            onChange={(e) => setDepositGBP(e.target.value)}
            className="w-full rounded-md border-[1.5px] border-line-2 bg-surface-2 pl-7 pr-3.5 py-2.5 text-[14px] text-ink placeholder:text-mut focus:border-gold-500 focus:bg-surface focus:outline-none"
          />
        </div>
        <p className="text-[11.5px] text-mut">
          Leave blank if no upfront deposit is required beyond the protected payment.
        </p>
      </div>

      {/* Booking model */}
      <div className="space-y-2">
        <span className="block text-[13px] font-semibold text-ink-2">Booking model</span>
        <div className="grid gap-2 sm:grid-cols-3">
          {[
            {
              id: "request" as const,
              label: "Request & accept",
              desc: "Review each request before confirming.",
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

      {/* Add-ons */}
      <div className="space-y-2">
        <span className="block text-[13px] font-semibold text-ink-2">Optional add-ons</span>
        <div className="flex flex-wrap items-center gap-3">
          <AddOnsSheet addOns={addOns} onChange={setAddOns} />
          <span className="text-[12px] text-mut">
            Customers can select extras when requesting this service.
          </span>
        </div>
      </div>

      {/* Error */}
      {error && (
        <p
          role="alert"
          className="rounded-md bg-blush px-3 py-2 text-[13px] font-medium text-blush-d"
        >
          {error}
        </p>
      )}

      {/* Actions */}
      <div className="flex flex-wrap items-center gap-3 border-t border-line pt-6">
        <button
          type="button"
          onClick={() => void handleSave(false)}
          disabled={saving || success}
          className="rounded-full border border-line-2 bg-surface-2 px-5 py-2.5 text-[13.5px] font-semibold text-ink-2 transition-colors hover:bg-surface disabled:opacity-50"
        >
          {saving && !success ? "Saving…" : "Save as draft"}
        </button>
        <button
          type="button"
          onClick={() => void handleSave(true)}
          disabled={saving || success}
          className="rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-5 py-2.5 text-[13.5px] font-semibold text-gold-ink shadow-gold transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          {saving && !success ? "Publishing…" : "Save & publish"}
        </button>

        {mode === "edit" && service && service.listingStatus !== "deleted" && (
          <>
            <PublishStatusDialog
              serviceId={service.id as string}
              serviceTitle={service.title}
              currentStatus={service.listingStatus as "draft" | "active" | "paused"}
              onStatusChanged={() => {
                router.push("/vendor/services");
                router.refresh();
              }}
            />
            <DeleteServiceDialog
              serviceId={service.id as string}
              serviceTitle={service.title}
              onDeleted={() => {
                router.push("/vendor/services");
                router.refresh();
              }}
            />
          </>
        )}

        <button
          type="button"
          onClick={() => router.push("/vendor/services")}
          disabled={saving}
          className="ml-auto rounded-full border border-line-2 bg-surface px-4 py-2.5 text-[13px] text-mut transition-colors hover:text-ink disabled:opacity-50"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
