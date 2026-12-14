"use client";

import * as React from "react";
import { ShieldCheck } from "lucide-react";

/** Pill shown on booking detail pages for enhanced-tier (childcare) bookings. */
export function ChildcareBookingBadge() {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-leaf-50 px-2.5 py-0.5 text-[12px] font-semibold text-leaf-800">
      <ShieldCheck className="size-3.5" aria-hidden="true" />
      Childcare — enhanced checks
    </span>
  );
}
