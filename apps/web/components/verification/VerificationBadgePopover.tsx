"use client";

import * as React from "react";
import Link from "next/link";
import { Check, ShieldCheck, X } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

interface VerificationBadgePopoverProps {
  enhanced?: boolean;
  variant?: "gold" | "leaf";
  label?: string;
}

export function VerificationBadgePopover({
  enhanced = false,
  variant = "gold",
  label = "Verified",
}: VerificationBadgePopoverProps) {
  const triggerClasses =
    variant === "gold"
      ? "inline-flex items-center gap-1 rounded-full border border-gold-200 bg-gold-100 px-2.5 py-0.5 text-[11.5px] font-bold text-gold-ink transition-colors hover:bg-gold-200/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-500"
      : "inline-flex items-center gap-1 rounded-full border border-leaf-200 bg-leaf-50 px-3 py-1 text-[12px] font-semibold text-leaf-800 transition-colors hover:bg-leaf-100/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-500";

  const iconClasses =
    variant === "gold" ? "size-3.5 text-gold-600" : "size-3.5 text-leaf-600";

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(triggerClasses, "cursor-pointer")}
          aria-label={`${label} — what Servyn checks and doesn't`}
        >
          <ShieldCheck className={iconClasses} strokeWidth={2} aria-hidden="true" />
          <span>{label}</span>
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-80 rounded-lg border border-line bg-surface p-4 shadow-soft"
      >
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-gold-600">
          Verification
        </p>
        <h3 className="mt-1 font-serif text-[1rem] font-semibold text-ink">
          What Servyn checks and doesn&apos;t
        </h3>

        <div className="mt-3 space-y-2.5 text-[12.5px] leading-[1.5] text-ink-2">
          <div>
            <p className="font-semibold text-ink">What Servyn checks</p>
            <ul className="mt-1 space-y-1">
              <li className="flex items-start gap-1.5">
                <Check className="mt-0.5 size-3.5 shrink-0 text-leaf-700" aria-hidden="true" />
                <span>Government-issued photo ID matches the provider&apos;s name</span>
              </li>
              <li className="flex items-start gap-1.5">
                <Check className="mt-0.5 size-3.5 shrink-0 text-leaf-700" aria-hidden="true" />
                <span>Proof of UK business or sole-trader registration</span>
              </li>
              {enhanced && (
                <li className="flex items-start gap-1.5">
                  <Check className="mt-0.5 size-3.5 shrink-0 text-leaf-700" aria-hidden="true" />
                  <span>
                    Enhanced DBS certificate, relevant qualifications, and professional references
                  </span>
                </li>
              )}
            </ul>
          </div>

          <div className="border-t border-line pt-2.5">
            <p className="font-semibold text-ink">What Servyn doesn&apos;t do</p>
            <ul className="mt-1 space-y-1 text-mut">
              <li className="flex items-start gap-1.5">
                <X className="mt-0.5 size-3.5 shrink-0 text-blush-d" aria-hidden="true" />
                <span>Does not guarantee service quality or outcomes</span>
              </li>
              <li className="flex items-start gap-1.5">
                <X className="mt-0.5 size-3.5 shrink-0 text-blush-d" aria-hidden="true" />
                <span>
                  Does not endorse personal suitability — always review profiles, ratings, and
                  cancellation policies before booking
                </span>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-3 border-t border-line pt-2.5">
          <Link
            href="/safety"
            className="text-[12px] font-semibold text-leaf-700 transition-colors hover:text-leaf-900"
          >
            Read our safety &amp; verification guide →
          </Link>
        </div>
      </PopoverContent>
    </Popover>
  );
}
