"use client";

import * as React from "react";
import Link from "next/link";
import { Clock, Pencil, PoundSterling } from "lucide-react";
import { cn } from "@/lib/utils";
import type { VendorService } from "@servyn/domain-catalog";

function formatMinorGBP(minor: number): string {
  return `£${(minor / 100).toFixed(2)}`;
}

function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}min`;
}

const STATUS_PILL: Record<VendorService["listingStatus"], { label: string; className: string }> = {
  active: { label: "Active", className: "bg-mint text-mint-d" },
  draft: { label: "Draft", className: "bg-butter text-butter-d" },
  paused: { label: "Paused", className: "bg-sky text-sky-d" },
  deleted: { label: "Deleted", className: "bg-blush text-blush-d" },
  flagged: { label: "Flagged", className: "bg-blush text-blush-d" },
  edit_requested: { label: "Edit requested", className: "bg-butter text-butter-d" },
};

interface ServiceCardProps {
  service: VendorService;
  categoryName?: string;
}

export function ServiceCard({ service, categoryName }: ServiceCardProps) {
  const pill = STATUS_PILL[service.listingStatus] ?? STATUS_PILL.draft;

  return (
    <div className="rounded-lg border border-line bg-surface p-4 shadow-soft transition-shadow hover:shadow-lift">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={cn(
                "inline-block rounded-full px-2.5 py-0.5 text-[11.5px] font-bold",
                pill.className,
              )}
            >
              {pill.label}
            </span>
            {categoryName && <span className="text-[12px] text-mut">{categoryName}</span>}
          </div>
          <h3 className="mt-1.5 truncate font-serif text-[16px] font-semibold leading-snug text-ink">
            {service.title}
          </h3>
          {service.description && (
            <p className="mt-1 line-clamp-2 text-[13px] leading-[1.5] text-ink-2">
              {service.description}
            </p>
          )}
        </div>

        <Link
          href={`/vendor/services/${service.id}`}
          className="flex shrink-0 items-center gap-1.5 rounded-full border border-line-2 bg-surface-2 px-3 py-1.5 text-[12.5px] font-semibold text-ink-2 transition-colors hover:border-gold-500 hover:text-ink"
          aria-label={`Edit ${service.title}`}
        >
          <Pencil className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
          Edit
        </Link>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-4 border-t border-line pt-3">
        <span className="flex items-center gap-1.5 text-[13px] font-semibold text-ink">
          <PoundSterling className="size-3.5 text-gold-600" strokeWidth={1.75} aria-hidden="true" />
          {formatMinorGBP(service.price.amountMinor)}
        </span>
        <span className="flex items-center gap-1.5 text-[13px] text-mut">
          <Clock className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
          {formatDuration(service.durationMinutes)}
        </span>
        {service.bookingModel !== "request" && (
          <span className="rounded-full bg-leaf-50 px-2 py-0.5 text-[11.5px] font-semibold text-leaf-700 capitalize">
            {service.bookingModel === "instant" ? "Instant booking" : "Quote only"}
          </span>
        )}
      </div>
    </div>
  );
}
