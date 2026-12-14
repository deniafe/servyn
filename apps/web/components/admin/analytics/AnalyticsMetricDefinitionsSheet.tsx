"use client";

import * as React from "react";
import { Dialog } from "radix-ui";
import { X } from "lucide-react";
import type { AnalyticsTab } from "@servyn/domain-admin";

interface MetricDef {
  name: string;
  formula: string;
  source: string;
}

const DEFINITIONS: Record<AnalyticsTab, MetricDef[]> = {
  vendor_supply: [
    { name: "Onboarded vendors", formula: "COUNT(vendor_profiles)", source: "Database" },
    {
      name: "Active vendors",
      formula: "Vendors with ≥1 active service",
      source: "Database",
    },
    {
      name: "Profile completion rate",
      formula: "Vendors with bio, photo, and service area set / total vendors × 100",
      source: "Database",
    },
    {
      name: "Category coverage",
      formula: "Distinct categories that have ≥1 active vendor",
      source: "Database",
    },
    {
      name: "Pending verifications",
      formula: "COUNT(verifications WHERE state = 'pending')",
      source: "Database",
    },
    {
      name: "Suspended vendors",
      formula: "Vendor profiles whose user account is suspended",
      source: "Database",
    },
  ],
  discovery: [
    {
      name: "Search events",
      formula: "PostHog event count: search_submitted",
      source: "PostHog",
    },
    {
      name: "Category page visits",
      formula: "PostHog event count: category_page_viewed",
      source: "PostHog",
    },
    {
      name: "Vendor profile views",
      formula: "PostHog event count: vendor_profile_viewed",
      source: "PostHog",
    },
    {
      name: "AI Match sessions",
      formula: "PostHog event count: ai_match_query_submitted",
      source: "PostHog",
    },
    {
      name: "AI Match consent rate",
      formula: "ai_match_consent_granted / ai_match_page_viewed × 100",
      source: "PostHog",
    },
    {
      name: "Search-to-booking conversion rate",
      formula: "Bookings in period / search_submitted events × 100",
      source: "Database + PostHog",
    },
  ],
  booking_health: [
    {
      name: "Total bookings",
      formula: "COUNT(bookings created in period)",
      source: "Database",
    },
    {
      name: "Completion rate",
      formula: "Completed bookings / non-cancelled bookings × 100",
      source: "Database",
    },
    {
      name: "Customer cancellation rate",
      formula: "Customer-initiated cancellations / total bookings × 100",
      source: "Database",
    },
    {
      name: "Vendor cancellation rate",
      formula: "Vendor-initiated cancellations / total bookings × 100",
      source: "Database",
    },
    { name: "No-show rate", formula: "No-show disputes / total bookings × 100", source: "Database" },
    {
      name: "Median vendor response time",
      formula: "Median minutes between booking_event requested → accepted",
      source: "Database",
    },
    {
      name: "Chat engagement rate",
      formula: "Completed bookings with ≥1 message / completed bookings × 100",
      source: "Database",
    },
  ],
  trust: [
    {
      name: "Review submission rate",
      formula: "Published reviews / completed bookings in period × 100",
      source: "Database",
    },
    {
      name: "Average rating",
      formula: "Mean rating from published reviews in period",
      source: "Database",
    },
    {
      name: "Complaints filed",
      formula: "New disputes opened in period",
      source: "Database",
    },
    {
      name: "Dispute resolution time",
      formula: "Median hours from dispute.opened_at → resolved_at (closed disputes only)",
      source: "Database",
    },
    {
      name: "Dispute outcome split",
      formula: "COUNT disputes resolved_customer vs resolved_vendor",
      source: "Database",
    },
    {
      name: "Open safety reports",
      formula: "COUNT(safeguarding_reports WHERE state IN ('open','under_review'))",
      source: "Database",
    },
  ],
  repeat_usage: [
    {
      name: "Favourites created",
      formula: "New favourites rows in period",
      source: "Database",
    },
    {
      name: "Repeat booking customers",
      formula: "Customers with ≥2 bookings in the period",
      source: "Database",
    },
    {
      name: "Returning customers",
      formula: "Customers with a booking in period AND at least one prior booking",
      source: "Database",
    },
    {
      name: "Vendor-as-customer activity",
      formula: "Distinct vendor users who also placed a booking as a customer",
      source: "Database",
    },
  ],
  commerce: [
    {
      name: "Active product listings",
      formula: "COUNT(products WHERE listing_status = 'active')",
      source: "Database",
    },
    { name: "Orders placed", formula: "COUNT(orders created in period)", source: "Database" },
    { name: "Bulk enquiries", formula: "COUNT(bulk_enquiries created in period)", source: "Database" },
    {
      name: "Order fulfilment rate",
      formula: "Orders with status delivered/completed / orders placed × 100",
      source: "Database",
    },
    {
      name: "Repeat purchase customers",
      formula: "Customers with ≥2 orders in the period",
      source: "Database",
    },
  ],
  search_performance: [
    {
      name: "Indexed pages",
      formula: "Total indexed URLs (requires Index Status API)",
      source: "Google Search Console",
    },
    { name: "Impressions", formula: "Total search impressions in period", source: "Google Search Console" },
    { name: "Clicks", formula: "Total clicks from search results in period", source: "Google Search Console" },
    { name: "Average CTR", formula: "Total clicks / total impressions × 100", source: "Google Search Console" },
    { name: "Average position", formula: "Mean ranking position for all queries", source: "Google Search Console" },
    { name: "Top queries", formula: "Top 10 queries by impressions in period", source: "Google Search Console" },
  ],
};

interface Props {
  tab: AnalyticsTab;
  open: boolean;
  onClose: () => void;
}

export function AnalyticsMetricDefinitionsSheet({ tab, open, onClose }: Props) {
  const defs = DEFINITIONS[tab] ?? [];

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[195] bg-leaf-950/55 backdrop-blur-xs" />
        <Dialog.Content
          aria-describedby="analytics-defs-desc"
          className="fixed inset-y-0 right-0 z-[200] flex w-full max-w-sm flex-col border-l border-line bg-surface shadow-drawer focus:outline-none"
        >
          <div className="flex items-center justify-between border-b border-line px-5 py-4">
            <div>
              <Dialog.Title className="font-serif text-[1.05rem] font-semibold text-ink">
                Metric definitions
              </Dialog.Title>
              <p id="analytics-defs-desc" className="text-[11.5px] text-mut">
                Formulas and data sources for the active tab.
              </p>
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                className="inline-flex size-8 items-center justify-center rounded-full text-mut hover:bg-surface-2 hover:text-ink"
                aria-label="Close"
              >
                <X className="size-4" />
              </button>
            </Dialog.Close>
          </div>

          <div className="flex-1 overflow-y-auto px-5 py-4">
            <div className="flex flex-col gap-4">
              {defs.map((def) => (
                <div key={def.name} className="rounded-md border border-line bg-surface-2 p-3.5">
                  <p className="text-[13px] font-semibold text-ink">{def.name}</p>
                  <p className="mt-1 text-[12.5px] leading-relaxed text-mut">{def.formula}</p>
                  <p className="mt-1.5 text-[11px] font-medium text-leaf-600">
                    Source: {def.source}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
