"use client";
import * as React from "react";
import type { BulkEnquiryDto } from "@servyn/shared";
import { EnquiryRowCard } from "@/components/enquiries/EnquiryRowCard";
import { EnquiryDetailSheet } from "@/components/enquiries/EnquiryDetailSheet";
import { Package } from "lucide-react";
import Link from "next/link";

interface Props {
  enquiries: BulkEnquiryDto[];
}

const TABS: Array<{ id: BulkEnquiryDto["state"] | "all"; label: string }> = [
  { id: "enquired", label: "Pending" },
  { id: "quoted", label: "Quoted" },
  { id: "converted", label: "Converted" },
  { id: "declined", label: "Declined" },
];

export function EnquiriesListClient({ enquiries }: Props) {
  const [activeTab, setActiveTab] = React.useState<BulkEnquiryDto["state"]>("enquired");
  const [selectedEnquiry, setSelectedEnquiry] = React.useState<BulkEnquiryDto | null>(null);

  const filtered = enquiries.filter((e) => e.state === activeTab);

  return (
    <>
      {/* Tab bar */}
      <div className="mb-5 flex gap-1 overflow-x-auto rounded-lg border border-line bg-surface p-1 shadow-soft">
        {TABS.map((tab) => {
          const count = enquiries.filter((e) => e.state === tab.id).length;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as BulkEnquiryDto["state"])}
              className={`flex shrink-0 items-center gap-1.5 rounded-md px-3.5 py-2 text-[13px] font-semibold transition-colors ${
                activeTab === tab.id
                  ? "bg-leaf-900 text-cream"
                  : "text-ink-2 hover:bg-surface-2 hover:text-ink"
              }`}
            >
              {tab.label}
              {count > 0 && (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold ${
                    activeTab === tab.id ? "bg-cream/15 text-cream" : "bg-surface-2 text-mut"
                  }`}
                >
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* List */}
      {filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-lg border border-line bg-surface py-16 text-center">
          <span className="mb-3 flex size-12 items-center justify-center rounded-full bg-surface-2 text-mut">
            <Package className="size-5" aria-hidden="true" />
          </span>
          <p className="text-[14px] font-semibold text-ink">No enquiries here</p>
          <p className="mt-1 text-[13px] text-mut">
            Bulk enquiries you submit will appear here.
          </p>
          <Link
            href="/market"
            className="mt-5 rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-5 py-2.5 text-[13px] font-semibold text-gold-ink shadow-gold"
          >
            Browse The Market
          </Link>
        </div>
      ) : (
        <ul className="flex flex-col gap-3">
          {filtered.map((enq) => (
            <li key={enq.id}>
              <EnquiryRowCard
                enquiry={enq}
                onViewDetails={setSelectedEnquiry}
              />
            </li>
          ))}
        </ul>
      )}

      <EnquiryDetailSheet
        enquiry={selectedEnquiry}
        onClose={() => setSelectedEnquiry(null)}
      />
    </>
  );
}
