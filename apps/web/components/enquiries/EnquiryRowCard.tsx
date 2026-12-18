import Image from "next/image";
import { Package } from "lucide-react";
import type { BulkEnquiryDto } from "@servyn/shared";
import { formatPence } from "@/lib/format-pence";

interface Props {
  enquiry: BulkEnquiryDto;
  onViewDetails: (enquiry: BulkEnquiryDto) => void;
}

const STATE_PILL: Record<
  BulkEnquiryDto["state"],
  { label: string; className: string }
> = {
  enquired: { label: "Pending", className: "bg-gold-100 text-butter-d" },
  quoted: { label: "Quote received", className: "bg-leaf-100 text-leaf-800" },
  converted: { label: "Converted", className: "bg-surface-2 text-ink-2" },
  declined: { label: "Declined", className: "bg-blush text-danger" },
};

export function EnquiryRowCard({ enquiry, onViewDetails }: Props) {
  const pill = STATE_PILL[enquiry.state] ?? STATE_PILL.enquired;

  return (
    <div className="flex items-center gap-4 rounded-lg border border-line bg-surface p-4 shadow-soft hover:border-line-2 hover:shadow-lift transition-shadow">
      {/* Thumbnail */}
      <div className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-[10px] border border-line bg-linear-to-br from-gold-50 to-butter/85">
        {enquiry.productImage ? (
          <Image
            src={enquiry.productImage}
            alt={enquiry.productTitle}
            width={56}
            height={56}
            unoptimized
            className="size-full object-cover"
          />
        ) : (
          <Package className="size-5 text-mut" aria-hidden="true" />
        )}
      </div>

      {/* Info */}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="truncate text-[14px] font-semibold text-ink">
            {enquiry.productTitle}
          </p>
          <span
            className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${pill.className}`}
          >
            {pill.label}
          </span>
        </div>
        <p className="mt-0.5 text-[12.5px] text-mut">
          Qty requested: {enquiry.request.quantity}
          {enquiry.quoteTotalMinor !== null && enquiry.quoteTotalMinor !== undefined && (
            <> · Quote: <span className="font-semibold text-ink">{formatPence(enquiry.quoteTotalMinor)}</span></>
          )}
        </p>
        <p className="mt-0.5 text-[12px] text-mut">
          {new Date(enquiry.createdAt).toLocaleDateString("en-GB", {
            day: "numeric",
            month: "short",
            year: "numeric",
          })}
        </p>
      </div>

      <button
        type="button"
        onClick={() => onViewDetails(enquiry)}
        className="shrink-0 rounded-full border border-line-2 px-4 py-2 text-[13px] font-semibold text-ink transition-colors hover:border-leaf-500 hover:text-leaf-900"
      >
        View details
      </button>
    </div>
  );
}
