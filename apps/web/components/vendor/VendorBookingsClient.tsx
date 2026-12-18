"use client";

import * as React from "react";
import Link from "next/link";
import {
  CalendarDays,
  List,
  MoreHorizontal,
} from "lucide-react";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import type { VendorBookingItemDto } from "@servyn/shared";
import { AcceptDeclineDialog } from "./AcceptDeclineDialog";
import { MarkCompleteDialog } from "./MarkCompleteDialog";
import { ReportNoShowDialog } from "./ReportNoShowDialog";
import { ProposeNewTimeDialog } from "./ProposeNewTimeDialog";
import { VendorBookingDetailDrawer } from "./VendorBookingDetailDrawer";
import { VendorCancelDialog } from "./VendorCancelDialog";

function formatMinorGBP(minor: number): string {
  return `£${(minor / 100).toFixed(2)}`;
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "Europe/London",
  });
}

function formatTimeSlot(iso: string): string {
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

const PAYMENT_PILL: Record<string, string> = {
  held: "bg-butter text-butter-d",
  releasable: "bg-gold-100 text-butter-d",
  released: "bg-mint text-mint-d",
  refunded: "bg-line text-mut",
  disputed: "bg-blush text-blush-d",
  under_review: "bg-sky text-sky-d",
  processing: "bg-sky text-sky-d",
  requires_payment: "bg-line text-mut",
};

type ViewMode = "list" | "calendar";
type StatusFilter =
  | "all"
  | "requested"
  | "upcoming"
  | "in_progress"
  | "completed"
  | "cancelled";

const FILTER_TABS: { key: StatusFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "requested", label: "Pending" },
  { key: "upcoming", label: "Upcoming" },
  { key: "in_progress", label: "In progress" },
  { key: "completed", label: "Completed" },
  { key: "cancelled", label: "Cancelled" },
];

// Week calendar helpers — HOUR_LABELS kept for future time-axis feature

function getWeekDays(): Date[] {
  const today = new Date();
  const days: Date[] = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() + i);
    days.push(d);
  }
  return days;
}

function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function VendorBookingsClient({
  initialBookings,
  initialNextCursor,
}: {
  initialBookings: VendorBookingItemDto[];
  initialNextCursor: string | null;
}) {
  const [bookings, setBookings] = React.useState<VendorBookingItemDto[]>(initialBookings);
  const [nextCursor, setNextCursor] = React.useState<string | null>(initialNextCursor);
  const [statusFilter, setStatusFilter] = React.useState<StatusFilter>("all");
  const [viewMode, setViewMode] = React.useState<ViewMode>("list");
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  // Dialog/drawer state
  const [acceptDeclineOpen, setAcceptDeclineOpen] = React.useState(false);
  const [markCompleteOpen, setMarkCompleteOpen] = React.useState(false);
  const [reportNoShowOpen, setReportNoShowOpen] = React.useState(false);
  const [proposeTimeOpen, setProposeTimeOpen] = React.useState(false);
  const [cancelOpen, setCancelOpen] = React.useState(false);
  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const [selectedBooking, setSelectedBooking] = React.useState<VendorBookingItemDto | null>(null);
  const [openMenuId, setOpenMenuId] = React.useState<string | null>(null);

  // Filter on the client — bookings are fetched for all statuses on mount
  const filtered = React.useMemo(() => {
    if (statusFilter === "all") return bookings;
    if (statusFilter === "upcoming") {
      return bookings.filter((b) => b.status === "accepted" || b.status === "confirmed");
    }
    return bookings.filter((b) => b.status === statusFilter);
  }, [bookings, statusFilter]);

  const weekDays = React.useMemo(() => getWeekDays(), []);

  async function fetchWithFilter(filter: StatusFilter) {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ limit: "100" });
      if (filter !== "all") params.set("status", filter);
      const res = await fetch(`/api/v1/vendor/bookings?${params.toString()}`);
      if (!res.ok) throw new Error("Failed to load bookings");
      const data = (await res.json()) as {
        ok: boolean;
        data?: { bookings: VendorBookingItemDto[]; nextCursor: string | null };
      };
      if (data.ok && data.data) {
        setBookings(data.data.bookings);
        setNextCursor(data.data.nextCursor);
      }
    } catch {
      setError("Failed to load bookings. Please refresh the page.");
    } finally {
      setLoading(false);
    }
  }

  async function loadMore() {
    if (!nextCursor || loading) return;
    setLoading(true);
    try {
      const params = new URLSearchParams({ limit: "50", cursor: nextCursor });
      if (statusFilter !== "all") params.set("status", statusFilter);
      const res = await fetch(`/api/v1/vendor/bookings?${params.toString()}`);
      if (!res.ok) throw new Error("Failed to load more");
      const data = (await res.json()) as {
        ok: boolean;
        data?: { bookings: VendorBookingItemDto[]; nextCursor: string | null };
      };
      if (data.ok && data.data) {
        setBookings((prev) => [...prev, ...data.data!.bookings]);
        setNextCursor(data.data.nextCursor);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load more bookings.");
    } finally {
      setLoading(false);
    }
  }

  function handleFilterChange(f: StatusFilter) {
    setStatusFilter(f);
    if (f !== statusFilter) {
      void fetchWithFilter(f);
    }
  }

  function openBookingAction(
    action: "accept" | "complete" | "no-show" | "propose" | "cancel" | "drawer",
    booking: VendorBookingItemDto,
  ) {
    setSelectedBooking(booking);
    setOpenMenuId(null);
    if (action === "accept") setAcceptDeclineOpen(true);
    else if (action === "complete") setMarkCompleteOpen(true);
    else if (action === "no-show") setReportNoShowOpen(true);
    else if (action === "propose") setProposeTimeOpen(true);
    else if (action === "cancel") setCancelOpen(true);
    else setDrawerOpen(true);
  }

  function handleActionSuccess() {
    // Refetch current filter
    void fetchWithFilter(statusFilter);
  }

  return (
    <div className="space-y-5">
      {/* Controls */}
      <div className="flex flex-wrap items-center gap-3">
        {/* Status filter tabs */}
        <div className="flex flex-wrap gap-1.5">
          {FILTER_TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => handleFilterChange(tab.key)}
              className={cn(
                "cursor-pointer rounded-full px-3 py-1 text-[12.5px] font-semibold transition-colors",
                statusFilter === tab.key
                  ? "bg-leaf-900 text-cream"
                  : "border border-line-2 bg-surface-2 text-ink-2 hover:border-leaf-500 hover:text-ink",
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* View toggle */}
        <div className="ml-auto flex rounded-md border border-line-2 bg-surface-2 p-0.5">
          <button
            type="button"
            onClick={() => setViewMode("list")}
            className={cn(
              "flex items-center gap-1.5 rounded px-3 py-1.5 text-[12px] font-semibold transition-colors",
              viewMode === "list" ? "bg-leaf-900 text-cream" : "text-ink-2 hover:text-ink",
            )}
          >
            <List className="size-3.5" /> List
          </button>
          <button
            type="button"
            onClick={() => setViewMode("calendar")}
            className={cn(
              "flex items-center gap-1.5 rounded px-3 py-1.5 text-[12px] font-semibold transition-colors",
              viewMode === "calendar" ? "bg-leaf-900 text-cream" : "text-ink-2 hover:text-ink",
            )}
          >
            <CalendarDays className="size-3.5" /> Week
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-md border border-blush bg-blush px-4 py-3 text-[13px] font-semibold text-blush-d">
          {error}
        </div>
      )}

      {/* List view */}
      {viewMode === "list" && (
        <div className="rounded-[18px] border border-line bg-surface shadow-soft">
          {loading && (
            <div className="flex items-center justify-center py-8">
              <span className="text-[13px] text-mut">Loading…</span>
            </div>
          )}

          {!loading && filtered.length === 0 && (
            <div className="py-16 text-center">
              <CalendarDays className="mx-auto mb-3 size-10 text-line-2" aria-hidden="true" />
              <p className="font-serif text-[1rem] font-semibold text-ink">No bookings found</p>
              <p className="mt-1 text-[13px] text-mut">
                {statusFilter === "all"
                  ? "Your bookings will appear here once customers book your services."
                  : `No bookings with status "${statusFilter}".`}
              </p>
            </div>
          )}

          {!loading && filtered.length > 0 && (
            <div className="divide-y divide-line">
              {filtered.map((booking) => (
                <div
                  key={booking.id}
                  className="relative flex flex-wrap items-center gap-3 px-5 py-3.5"
                >
                  {/* Time + date */}
                  <div className="w-28 shrink-0">
                    <p className="text-[13px] font-semibold text-ink">
                      {formatTimeSlot(booking.scheduledAtIso)}
                    </p>
                    <p className="text-[11.5px] text-mut">{formatDate(booking.scheduledAtIso)}</p>
                  </div>

                  {/* Service + customer */}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13.5px] font-semibold text-ink">
                      {booking.serviceTitle}
                    </p>
                    <p className="text-[12px] text-mut">
                      {booking.customerName} · {booking.durationMinutes} min
                    </p>
                  </div>

                  {/* Status pills */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={cn(
                        "rounded-full px-2.5 py-0.5 text-[11px] font-bold",
                        STATUS_PILL[booking.status] ?? "bg-surface-2 text-mut",
                      )}
                    >
                      {booking.status.replace(/_/g, " ")}
                    </span>
                    {booking.paymentState && (
                      <span
                        className={cn(
                          "rounded-full px-2.5 py-0.5 text-[11px] font-bold",
                          PAYMENT_PILL[booking.paymentState] ?? "bg-surface-2 text-mut",
                        )}
                      >
                        {booking.paymentState.replace(/_/g, " ")}
                      </span>
                    )}
                  </div>

                  {/* Amount */}
                  <span className="font-serif text-[14px] font-semibold text-ink">
                    {formatMinorGBP(booking.grossMinor)}
                  </span>

                  {/* Actions menu */}
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setOpenMenuId(openMenuId === booking.id ? null : booking.id)}
                      className="flex size-8 cursor-pointer items-center justify-center rounded-full border border-line-2 bg-surface-2 text-ink-2 hover:border-leaf-500 hover:text-ink"
                      aria-label="Actions"
                    >
                      <MoreHorizontal className="size-4" />
                    </button>

                    {openMenuId === booking.id && (
                      <div className="absolute right-0 top-9 z-10 w-48 rounded-lg border border-line bg-surface py-1.5 shadow-modal">
                        <button
                          type="button"
                          onClick={() => openBookingAction("drawer", booking)}
                          className="flex w-full cursor-pointer items-center px-4 py-2 text-[13px] text-ink-2 hover:bg-surface-2 hover:text-ink"
                        >
                          View details
                        </button>
                        {booking.status === "requested" && (
                          <button
                            type="button"
                            onClick={() => openBookingAction("accept", booking)}
                            className="flex w-full cursor-pointer items-center px-4 py-2 text-[13px] text-ink-2 hover:bg-surface-2 hover:text-ink"
                          >
                            Accept / Decline
                          </button>
                        )}
                        {(booking.status === "accepted" ||
                          booking.status === "confirmed" ||
                          booking.status === "in_progress") && (
                          <>
                            {(booking.status === "accepted" || booking.status === "confirmed") && (
                              <button
                                type="button"
                                onClick={() => openBookingAction("propose", booking)}
                                className="flex w-full cursor-pointer items-center px-4 py-2 text-[13px] text-ink-2 hover:bg-surface-2 hover:text-ink"
                              >
                                Propose new time
                              </button>
                            )}
                            {(booking.status === "confirmed" || booking.status === "in_progress") && (
                              <button
                                type="button"
                                onClick={() => openBookingAction("complete", booking)}
                                className="flex w-full cursor-pointer items-center px-4 py-2 text-[13px] text-ink-2 hover:bg-surface-2 hover:text-ink"
                              >
                                Mark complete
                              </button>
                            )}
                            {booking.status === "confirmed" && (
                              <button
                                type="button"
                                onClick={() => openBookingAction("no-show", booking)}
                                className="flex w-full cursor-pointer items-center px-4 py-2 text-[13px] text-ink-2 hover:bg-surface-2 hover:text-ink"
                              >
                                Report no-show
                              </button>
                            )}
                            {(booking.status === "accepted" || booking.status === "confirmed") && (
                              <button
                                type="button"
                                onClick={() => openBookingAction("cancel", booking)}
                                className="flex w-full cursor-pointer items-center px-4 py-2 text-[13px] text-blush-d hover:bg-surface-2"
                              >
                                Cancel booking
                              </button>
                            )}
                          </>
                        )}
                        <Link
                          href={`/vendor/bookings/${booking.id}`}
                          className="flex w-full cursor-pointer items-center px-4 py-2 text-[13px] text-leaf-700 hover:bg-surface-2"
                          onClick={() => setOpenMenuId(null)}
                        >
                          Full detail page →
                        </Link>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {nextCursor && (
            <div className="border-t border-line p-4 text-center">
              <button
                type="button"
                onClick={() => void loadMore()}
                disabled={loading}
                className="cursor-pointer rounded-full border border-line-2 bg-surface-2 px-5 py-2 text-[13px] font-semibold text-ink-2 hover:border-leaf-500 disabled:opacity-50"
              >
                {loading ? "Loading…" : "Load more"}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Week calendar view */}
      {viewMode === "calendar" && (
        <div className="rounded-[18px] border border-line bg-surface shadow-soft overflow-hidden">
          <div className="grid grid-cols-7 divide-x divide-line border-b border-line bg-surface-2">
            {weekDays.map((day, i) => (
              <div key={i} className="px-2 py-2.5 text-center">
                <p className="text-[11px] font-bold uppercase tracking-wider text-mut">
                  {day.toLocaleDateString("en-GB", { weekday: "short" })}
                </p>
                <p className={cn(
                  "mt-0.5 font-serif text-[1rem] font-semibold",
                  isSameDay(day, new Date()) ? "text-leaf-700" : "text-ink",
                )}>
                  {day.getDate()}
                </p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 divide-x divide-line overflow-y-auto max-h-[480px]">
            {weekDays.map((day, dayIdx) => {
              const dayBookings = filtered.filter((b) =>
                isSameDay(new Date(b.scheduledAtIso), day),
              );
              return (
                <div key={dayIdx} className="min-h-[200px] p-1.5 space-y-1">
                  {dayBookings.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => openBookingAction("drawer", b)}
                      className={cn(
                        "w-full rounded border text-left px-1.5 py-1 cursor-pointer transition-colors hover:bg-gold-50",
                        b.status === "requested"
                          ? "border-gold-300 bg-gold-50"
                          : "border-leaf-200 bg-leaf-50",
                      )}
                    >
                      <p className="text-[10.5px] font-bold text-leaf-700">
                        {formatTimeSlot(b.scheduledAtIso)}
                      </p>
                      <p className="truncate text-[11px] font-semibold text-ink">{b.serviceTitle}</p>
                      <p className="text-[10.5px] text-mut">{b.customerName}</p>
                    </button>
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Dialogs & drawer */}
      {selectedBooking && (
        <>
          <AcceptDeclineDialog
            open={acceptDeclineOpen}
            onOpenChange={setAcceptDeclineOpen}
            bookingId={selectedBooking.id}
            serviceTitle={selectedBooking.serviceTitle}
            customerName={selectedBooking.customerName}
            scheduledAtIso={selectedBooking.scheduledAtIso}
            onSuccess={handleActionSuccess}
          />
          <MarkCompleteDialog
            open={markCompleteOpen}
            onOpenChange={setMarkCompleteOpen}
            bookingId={selectedBooking.id}
            serviceTitle={selectedBooking.serviceTitle}
            onSuccess={handleActionSuccess}
          />
          <ReportNoShowDialog
            open={reportNoShowOpen}
            onOpenChange={setReportNoShowOpen}
            bookingId={selectedBooking.id}
            serviceTitle={selectedBooking.serviceTitle}
            onSuccess={handleActionSuccess}
          />
          <ProposeNewTimeDialog
            open={proposeTimeOpen}
            onOpenChange={setProposeTimeOpen}
            bookingId={selectedBooking.id}
            currentScheduledAtIso={selectedBooking.scheduledAtIso}
            onSuccess={handleActionSuccess}
          />
          <VendorCancelDialog
            open={cancelOpen}
            onOpenChange={setCancelOpen}
            bookingId={selectedBooking.id}
            serviceTitle={selectedBooking.serviceTitle}
            grossMinor={selectedBooking.grossMinor}
            onSuccess={handleActionSuccess}
          />
          <VendorBookingDetailDrawer
            open={drawerOpen}
            onOpenChange={setDrawerOpen}
            booking={selectedBooking}
            onActionComplete={handleActionSuccess}
          />
        </>
      )}
    </div>
  );
}
