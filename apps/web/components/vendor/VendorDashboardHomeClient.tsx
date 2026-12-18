"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertCircle,
  BarChart3,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Clock,
  CreditCard,
  Receipt,
  ShieldCheck,
  Star,
  Wrench,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { VendorBookingItemDto } from "@servyn/shared";
import { EarlyAdopterStatusDialog } from "./EarlyAdopterStatusDialog";
import type { EarlyAdopterWaiver } from "./EarlyAdopterStatusDialog";
import { VendorAiCoachCard } from "./VendorAiCoachCard";

function formatMinorGBP(minor: number): string {
  return `£${(minor / 100).toFixed(2)}`;
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/London",
  });
}

const STATUS_PILL: Record<string, string> = {
  confirmed: "bg-mint text-mint-d",
  accepted: "bg-mint text-mint-d",
  completed: "bg-leaf-100 text-leaf-700",
  requested: "bg-butter text-butter-d",
  in_progress: "bg-sky text-sky-d",
  cancelled: "bg-blush text-blush-d",
  declined: "bg-blush text-blush-d",
  under_review: "bg-line text-mut",
};

interface Props {
  businessName: string;
  verificationStatus: string;
  todayBookings: VendorBookingItemDto[];
  pendingCount: number;
  heldMinor: number;
  releasableMinor: number;
  releasedMinor: number;
  ratingAvg: number;
  ratingCount: number;
  profileCompleteness: number;
  completenessItems: Array<{ label: string; done: boolean }>;
  earlyAdopterWaiver: EarlyAdopterWaiver | null;
}

export function VendorDashboardHomeClient({
  businessName,
  verificationStatus,
  todayBookings,
  pendingCount,
  heldMinor,
  releasableMinor,
  releasedMinor,
  ratingAvg,
  ratingCount,
  profileCompleteness,
  completenessItems,
  earlyAdopterWaiver,
}: Props) {
  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-gold-100 px-3 py-1 text-[11.5px] font-bold text-butter-d">
            <Wrench className="size-3.5" aria-hidden="true" />
            Vendor dashboard
          </span>
          {/* Early-adopter badge + dialog (AD-51) */}
          {earlyAdopterWaiver && (
            <EarlyAdopterStatusDialog
              waiver={earlyAdopterWaiver}
              trigger={
                <button className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-mint px-3 py-1 text-[11.5px] font-bold text-mint-d hover:opacity-90">
                  <Star className="size-3.5 fill-leaf-600 text-leaf-600" aria-hidden="true" />
                  Early adopter
                </button>
              }
            />
          )}
        </div>
        <h1 className="mt-2 font-serif text-[clamp(1.5rem,2.5vw,2rem)] font-semibold leading-tight text-ink">
          {businessName}
        </h1>
        <p className="mt-1 text-[13.5px] text-mut">
          {new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
        </p>
      </div>

      <VendorAiCoachCard role="vendor" />

      {/* Earnings snapshot */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-lg border border-line bg-surface p-5 shadow-soft">
          <p className="text-[11px] font-bold uppercase tracking-wider text-mut">Protected (held)</p>
          <p className="mt-1.5 font-serif text-[1.6rem] font-semibold text-leaf-800">
            {formatMinorGBP(heldMinor)}
          </p>
          <p className="mt-0.5 text-[12px] text-mut">Awaiting release</p>
        </div>
        <div className="rounded-lg border border-line bg-surface p-5 shadow-soft">
          <p className="text-[11px] font-bold uppercase tracking-wider text-mut">Ready to release</p>
          <p className="mt-1.5 font-serif text-[1.6rem] font-semibold text-leaf-800">
            {formatMinorGBP(releasableMinor)}
          </p>
          <p className="mt-0.5 text-[12px] text-mut">Confirmed by customer</p>
        </div>
        <div className="rounded-lg border border-line bg-surface p-5 shadow-soft">
          <p className="text-[11px] font-bold uppercase tracking-wider text-mut">Total released</p>
          <p className="mt-1.5 font-serif text-[1.6rem] font-semibold text-leaf-800">
            {formatMinorGBP(releasedMinor)}
          </p>
          <p className="mt-0.5 text-[12px] text-mut">All time</p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        {/* Left column */}
        <div className="space-y-6">
          {/* Today's schedule */}
          <section className="rounded-[18px] border border-line bg-surface p-6 shadow-soft">
            <div className="mb-4 flex items-center justify-between gap-2">
              <h2 className="font-serif text-[1.1rem] font-semibold text-ink">Today&apos;s schedule</h2>
              <Link
                href="/vendor/bookings"
                className="text-[12.5px] font-semibold text-leaf-700 hover:underline"
              >
                All bookings →
              </Link>
            </div>

            {todayBookings.length === 0 ? (
              <div className="rounded-md border border-dashed border-line bg-surface-2 py-10 text-center">
                <CalendarDays className="mx-auto mb-2 size-8 text-line-2" aria-hidden="true" />
                <p className="text-[13px] font-semibold text-ink-2">Nothing scheduled today</p>
                <p className="text-[12px] text-mut">Your bookings will appear here</p>
              </div>
            ) : (
              <div className="divide-y divide-line">
                {todayBookings.map((b) => (
                  <div key={b.id} className="flex items-center gap-3 py-3">
                    <div className="flex size-10 shrink-0 flex-col items-center justify-center rounded-[10px] bg-leaf-50">
                      <span className="text-[10px] font-bold uppercase text-leaf-700">
                        {formatTime(b.scheduledAtIso).split(":")[0]}
                      </span>
                      <span className="text-[10px] text-leaf-600">
                        :{formatTime(b.scheduledAtIso).split(":")[1]}
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13.5px] font-semibold text-ink">{b.serviceTitle}</p>
                      <p className="text-[12px] text-mut">{b.customerName} · {b.durationMinutes} mins</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={cn(
                          "rounded-full px-2.5 py-0.5 text-[11px] font-bold",
                          STATUS_PILL[b.status] ?? "bg-surface-2 text-mut",
                        )}
                      >
                        {b.status.replace(/_/g, " ")}
                      </span>
                      <span className="font-serif text-[13.5px] font-semibold text-ink">
                        {formatMinorGBP(b.grossMinor)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Pending requests banner */}
          {pendingCount > 0 && (
            <div className="flex items-center justify-between gap-4 rounded-lg border border-gold-300 bg-gold-50 px-5 py-4 shadow-soft">
              <div className="flex items-center gap-3">
                <Clock className="size-5 text-gold-600" aria-hidden="true" />
                <div>
                  <p className="text-[13.5px] font-semibold text-ink">
                    {pendingCount} pending request{pendingCount > 1 ? "s" : ""} awaiting your response
                  </p>
                  <p className="text-[12px] text-mut">Customers are waiting &mdash; respond within 24 hours</p>
                </div>
              </div>
              <Link
                href="/vendor/requests"
                className="shrink-0 rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-4 py-2 text-[13px] font-semibold text-gold-ink shadow-gold hover:brightness-105"
              >
                Review requests
              </Link>
            </div>
          )}

          {/* Quick links */}
          <div className="grid gap-2.5 sm:grid-cols-2">
            {[
              { href: "/vendor/requests", icon: BookOpen, label: "Booking requests", sub: `${pendingCount} pending`, tint: "bg-gold-50" },
              { href: "/vendor/bookings", icon: CalendarDays, label: "All bookings", sub: "List & calendar view", tint: "bg-leaf-50" },
              { href: "/vendor/earnings", icon: Receipt, label: "Earnings & payouts", sub: "Balance & history", tint: "bg-mint" },
              { href: "/vendor/connect", icon: CreditCard, label: "Payout setup", sub: "Stripe Connect onboarding", tint: "bg-gold-50" },
              { href: "/vendor/exports", icon: BarChart3, label: "Reports & exports", sub: "CSV, PDF, statements", tint: "bg-sky" },
            ].map(({ href, icon: Icon, label, sub, tint }) => (
              <Link
                key={href}
                href={href}
                className="flex items-center gap-3 rounded-md border border-line bg-surface-2 p-3.5 transition-colors hover:border-gold-400 hover:bg-surface"
              >
                <span className={cn("flex size-9 items-center justify-center rounded-[10px]", tint)}>
                  <Icon className="size-4 text-leaf-700" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-ink">{label}</p>
                  <p className="text-[12px] text-mut">{sub}</p>
                </div>
              </Link>
            ))}
          </div>
        </div>

        {/* Right column */}
        <div className="space-y-5">
          {/* Profile completeness */}
          <section className="rounded-[18px] border border-line bg-surface p-5 shadow-soft">
            <h2 className="mb-3 font-serif text-[1rem] font-semibold text-ink">Profile completeness</h2>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[12px] text-mut">{profileCompleteness}% complete</span>
              {profileCompleteness === 100 ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-mint px-2 py-0.5 text-[11px] font-bold text-mint-d">
                  <CheckCircle2 className="size-3" /> Complete
                </span>
              ) : (
                <span className="rounded-full bg-butter px-2 py-0.5 text-[11px] font-bold text-butter-d">
                  Incomplete
                </span>
              )}
            </div>
            <div className="h-1.5 w-full rounded-full bg-leaf-100">
              <div
                className="h-1.5 rounded-full bg-leaf-600 transition-all duration-500"
                style={{ width: `${profileCompleteness}%` }}
              />
            </div>
            <ul className="mt-3 space-y-2">
              {completenessItems.map(({ label, done }) => (
                <li key={label} className="flex items-center gap-2 text-[12.5px]">
                  {done ? (
                    <CheckCircle2 className="size-3.5 shrink-0 text-leaf-600" aria-hidden="true" />
                  ) : (
                    <AlertCircle className="size-3.5 shrink-0 text-gold-500" aria-hidden="true" />
                  )}
                  {label.toLowerCase().includes("stripe") || label.toLowerCase().includes("payout") ? (
                    <Link
                      href="/vendor/connect"
                      className={done ? "text-mut line-through hover:text-leaf-700" : "font-medium text-leaf-700 hover:underline"}
                    >
                      {label}
                    </Link>
                  ) : (
                    <span className={done ? "text-mut line-through" : "text-ink-2"}>{label}</span>
                  )}
                </li>
              ))}
            </ul>
          </section>

          {/* Reviews */}
          <section className="rounded-[18px] border border-line bg-surface p-5 shadow-soft">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-serif text-[1rem] font-semibold text-ink">Reviews</h2>
              <Link href="/vendor/reviews" className="text-[12.5px] font-semibold text-leaf-700 hover:underline">
                View all →
              </Link>
            </div>
            {ratingCount === 0 ? (
              <p className="mt-3 text-[12.5px] text-mut">No reviews yet — complete your first booking to receive reviews.</p>
            ) : (
              <div className="mt-3 flex items-center gap-3">
                <span className="font-serif text-[2rem] font-semibold text-ink">
                  {(ratingAvg / 100).toFixed(1)}
                </span>
                <div>
                  <div className="flex items-center gap-0.5">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <Star
                        key={s}
                        className={cn(
                          "size-3.5",
                          s <= Math.round(ratingAvg / 100)
                            ? "fill-gold-500 text-gold-500"
                            : "text-line",
                        )}
                        aria-hidden="true"
                      />
                    ))}
                  </div>
                  <p className="text-[12px] text-mut">{ratingCount} review{ratingCount !== 1 ? "s" : ""}</p>
                </div>
              </div>
            )}
          </section>

          {/* Verification status */}
          <section className="rounded-[18px] border border-line bg-surface p-5 shadow-soft">
            <div className="flex items-center gap-2">
              <ShieldCheck
                className={cn(
                  "size-5",
                  verificationStatus === "verified" ? "text-leaf-600" : "text-gold-500",
                )}
                aria-hidden="true"
              />
              <h2 className="font-serif text-[1rem] font-semibold text-ink">Verification</h2>
            </div>
            <p className={cn(
              "mt-2 rounded-full px-2.5 py-0.5 text-[11px] font-bold w-fit",
              verificationStatus === "verified"
                ? "bg-mint text-mint-d"
                : verificationStatus === "pending"
                  ? "bg-butter text-butter-d"
                  : verificationStatus === "rejected"
                    ? "bg-blush text-blush-d"
                    : "bg-surface-2 text-mut",
            )}>
              {verificationStatus.charAt(0).toUpperCase() + verificationStatus.slice(1)}
            </p>
            {verificationStatus !== "verified" && (
              <Link
                href="/vendor/verification"
                className="mt-3 inline-flex items-center rounded-full border border-line-2 bg-surface-2 px-4 py-2 text-[12.5px] font-semibold text-ink-2 hover:border-leaf-500 hover:text-ink"
              >
                Upload documents →
              </Link>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
