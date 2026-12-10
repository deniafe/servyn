"use client";

import * as React from "react";
import { Info } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

const GUIDANCE: Record<string, { range: string; note: string }> = {
  "hair-beauty": {
    range: "£25 – £150",
    note: "Protective styles and colour services tend to command the highest prices.",
  },
  "braids-locs": { range: "£40 – £180", note: "Full head box braids or locs typically £80–£140." },
  "natural-hair": { range: "£25 – £80", note: "Wash and style services are common in this range." },
  "makeup-nails": {
    range: "£30 – £120",
    note: "Bridal and occasion makeup sits at the higher end.",
  },
  "barbering-grooming": {
    range: "£15 – £50",
    note: "Standard cuts usually £20–£30; include beard grooming at £35+.",
  },
  "events-celebrations": {
    range: "£200 – £2,000+",
    note: "Full event coordination packages vary widely based on guest count.",
  },
  "event-decoration": {
    range: "£100 – £800",
    note: "Balloon arches and backdrops are popular entry-level services.",
  },
  "event-rentals": {
    range: "£50 – £500",
    note: "Price per item or bundle; include delivery/setup charges.",
  },
  "djs-mcs": { range: "£150 – £600", note: "4–6 hour sets are typical for weddings and parties." },
  "catering-food": {
    range: "£8 – £40 per head",
    note: "Small chops and party trays are popular entry-level offerings.",
  },
  "small-chops": {
    range: "£6 – £15 per head",
    note: "Common for 20–100 guests; set a minimum order quantity.",
  },
  "personal-chefs": {
    range: "£150 – £500",
    note: "Half-day home chef sessions usually £200–£350.",
  },
  "cakes-baking": {
    range: "£50 – £400",
    note: "Tiered celebration cakes for 50+ guests start at £150.",
  },
  "childcare-family": {
    range: "£10 – £18 per hour",
    note: "Overnight rates and specialist care attract a premium.",
  },
  "fashion-tailoring": {
    range: "£40 – £300",
    note: "Custom Ankara outfits and alterations are most popular.",
  },
  "home-services": {
    range: "£15 – £35 per hour",
    note: "Deep clean packages (3–4h) often £60–£100.",
  },
};

interface PriceGuidancePopoverProps {
  categorySlug: string | undefined;
}

export function PriceGuidancePopover({ categorySlug }: PriceGuidancePopoverProps) {
  const guidance = categorySlug ? (GUIDANCE[categorySlug] ?? null) : null;

  if (!guidance) return null;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-gold-600 transition-colors hover:text-gold-500"
        >
          <Info className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
          Typical price range
        </button>
      </PopoverTrigger>
      <PopoverContent
        className="w-72 rounded-lg border border-line bg-surface p-4 shadow-soft"
        sideOffset={6}
      >
        <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-gold-600">
          Price guidance
        </p>
        <p className="mt-1 font-serif text-[22px] font-semibold leading-tight text-ink">
          {guidance.range}
        </p>
        <p className="mt-1.5 text-[13px] leading-[1.55] text-ink-2">{guidance.note}</p>
        <p className="mt-2 text-[11.5px] text-mut">
          Prices from Servyn provider data. Set yours based on your experience and market.
        </p>
      </PopoverContent>
    </Popover>
  );
}
