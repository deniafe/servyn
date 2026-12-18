"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useUser } from "@clerk/nextjs";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Flag,
  Heart,
  MapPin,
  MessageSquare,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Star,
} from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  APPLE_SPRING_SNAPPY,
  HeartPulse,
  useRevealMotion,
} from "@/components/ui/motion";
import { StripeCheckoutDialog } from "@/components/demo/StripeCheckoutDialog";
import { QuoteRequestFormDialog } from "@/components/booking/QuoteRequestFormDialog";
import { LeafletServiceMap } from "@/components/services/LeafletServiceMap";
import { SignInPromptDialog } from "@/components/auth/SignInPromptDialog";
import { VerificationBadgePopover } from "@/components/verification/VerificationBadgePopover";
import { ReportReviewDialog } from "@/components/review/ReportReviewDialog";
import { useFavourite } from "@/hooks/use-favourite";
import {
  createInvoiceAndSend,
  startOrGetConversation,
  startOrGetConversationAsync,
  updateServiceOfferBookingDetails,
  useDemoFlow,
  type DemoInvoice,
} from "@/lib/demo-flow-store";
import { isSlotBooked } from "@/lib/payout-rules";
import type { ServiceProvider } from "@/lib/data/services";
import { cn } from "@/lib/utils";

const STARS = [0, 1, 2, 3, 4] as const;

function formatGBP(amount: number): string {
  return `£${amount.toFixed(2)}`;
}

function isSlotAtLeast24HoursAway(dayId: string, time: string, nowMs: number): boolean {
  if (nowMs <= 0) return true;
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dayId);
  const timeMatch = /^(\d{2}):(\d{2})$/.exec(time);
  if (!dateMatch || !timeMatch) return true;
  const slotDate = new Date(
    Number(dateMatch[1]),
    Number(dateMatch[2]) - 1,
    Number(dateMatch[3]),
    Number(timeMatch[1]),
    Number(timeMatch[2]),
    0,
    0,
  );
  return slotDate.getTime() >= nowMs + 24 * 60 * 60 * 1000;
}

function getDiscountedOfferingPrice(
  offering: ServiceProvider["offerings"][number],
  offer: DemoInvoice | null,
  totalOfferingsCount: number,
): {
  originalPrice: number;
  effectivePrice: number;
  hasDiscount: boolean;
  savings: number;
} {
  if (!offer) {
    return {
      originalPrice: offering.price,
      effectivePrice: offering.price,
      hasDiscount: false,
      savings: 0,
    };
  }

  if (
    offering.name.toLowerCase() === offer.title.toLowerCase() ||
    totalOfferingsCount === 1
  ) {
    const offerPrice = Math.round(offer.subtotalMinor) / 100;
    if (offerPrice < offering.price) {
      return {
        originalPrice: offering.price,
        effectivePrice: offerPrice,
        hasDiscount: true,
        savings: Math.round((offering.price - offerPrice) * 100) / 100,
      };
    }
  } else if (
    offer.originalAmountMinor &&
    offer.originalAmountMinor > offer.subtotalMinor
  ) {
    const ratio = offer.subtotalMinor / offer.originalAmountMinor;
    const discounted = Math.max(1, Math.round(offering.price * ratio * 100) / 100);
    if (discounted < offering.price) {
      return {
        originalPrice: offering.price,
        effectivePrice: discounted,
        hasDiscount: true,
        savings: Math.round((offering.price - discounted) * 100) / 100,
      };
    }
  }

  return {
    originalPrice: offering.price,
    effectivePrice: offering.price,
    hasDiscount: false,
    savings: 0,
  };
}

export function ServiceProviderDetail({
  provider,
  initialSaved = false,
  vendorProfileId,
}: {
  provider: ServiceProvider;
  /** Whether the signed-in customer has already saved this vendor (server-hydrated). */
  initialSaved?: boolean;
  /** The DB vendor profile ID used for the favourites API. Undefined for mock/demo vendors. */
  vendorProfileId?: string;
}) {
  const router = useRouter();
  const { user } = useUser();
  const { currentUserId, conversations, invoices, customServices } = useDemoFlow();
  const allBookedSlots = React.useMemo<string[]>(() => {
    const liveSvc = customServices.find(
      (s) =>
        s.slug === provider.id ||
        (provider.ownerUserId && s.ownerUserId === provider.ownerUserId),
    );
    const localBooked = invoices
      .filter((inv) => {
        if (
          inv.kind !== "service" ||
          (inv.status !== "paid_held" &&
            inv.status !== "delivered" &&
            inv.status !== "released") ||
          !inv.agreedDate
        ) {
          return false;
        }
        return (
          (provider.ownerUserId && inv.providerUserId === provider.ownerUserId) ||
          inv.providerName.trim().toLowerCase() === provider.name.trim().toLowerCase()
        );
      })
      .map((inv) => inv.agreedDate!.trim());
    return Array.from(
      new Set([
        ...(provider.bookedSlots ?? []),
        ...(liveSvc?.bookedSlots ?? []),
        ...localBooked,
      ]),
    );
  }, [provider.bookedSlots, provider.id, provider.ownerUserId, provider.name, customServices, invoices]);
  const isOwner = Boolean(
    currentUserId && provider.ownerUserId && currentUserId === provider.ownerUserId,
  );
  const isSampleProfile = !provider.ownerUserId;
  const nowMinuteMs = React.useSyncExternalStore(
    () => () => {},
    () => Math.floor(Date.now() / 60_000) * 60_000,
    () => 0,
  );
  const offerIdParam = React.useSyncExternalStore(
    () => () => {},
    () => new URLSearchParams(window.location.search).get("offer"),
    () => null,
  );

  const activeServiceOffer = React.useMemo<DemoInvoice | null>(() => {
    if (!currentUserId || isOwner) return null;
    const eligible = invoices.filter((inv) => {
      if (inv.kind !== "service" || inv.status !== "sent") return false;
      if (inv.customerUserId !== currentUserId) return false;
      const conv = conversations.find((c) => c.id === inv.conversationId);
      const matchesProvider =
        conv?.providerSlug === provider.id ||
        Boolean(provider.ownerUserId && inv.providerUserId === provider.ownerUserId) ||
        inv.providerName.toLowerCase() === provider.name.toLowerCase();
      return matchesProvider;
    });
    if (eligible.length === 0) return null;
    if (offerIdParam) {
      const matched = eligible.find((inv) => inv.id === offerIdParam);
      if (matched) return matched;
    }
    return eligible[0] ?? null;
  }, [isOwner, invoices, conversations, provider.id, provider.ownerUserId, provider.name, currentUserId, offerIdParam]);
  const currentUserName =
    user?.fullName ||
    user?.firstName ||
    user?.primaryEmailAddress?.emailAddress ||
    "Customer";
  const reduce = useReducedMotion();
  const headerReveal = useRevealMotion();
  const defaultRealOfferingId =
    provider.offerings.find((o) => o.isRealService)?.id ?? null;
  const [selectedOfferingId, setSelectedOfferingId] = React.useState<string | null>(
    defaultRealOfferingId,
  );
  const selectedOffering =
    provider.offerings.find((item) => item.id === selectedOfferingId) ?? null;
  const activeRealServiceId = selectedOffering?.isRealService
    ? selectedOffering.id
    : (provider.offerings.find((o) => o.isRealService)?.id ?? null);

  type LiveAvailabilityDay = {
    id: string;
    weekday: string;
    dayNum: number;
    monthLabel: string;
    freeCount: number;
    slots: Array<{ time: string; available: boolean; booked?: boolean; iso?: string }>;
  };
  const [liveSlotResult, setLiveSlotResult] = React.useState<{
    serviceId: string;
    days: LiveAvailabilityDay[];
  } | null>(null);

  React.useEffect(() => {
    if (!activeRealServiceId) return;
    let cancelled = false;
    const now = new Date();
    const from = now.toISOString().slice(0, 10);
    const to = new Date(now.getTime() + 60 * 86_400_000).toISOString().slice(0, 10);
    fetch(`/api/v1/services/${encodeURIComponent(activeRealServiceId)}/slots?from=${from}&to=${to}`)
      .then((res) => (res.ok ? (res.json() as Promise<{ days?: Array<{ date: string; slots: string[] }> }>) : null))
      .then((data) => {
        if (cancelled) return;
        if (!data?.days) {
          setLiveSlotResult({ serviceId: activeRealServiceId, days: [] });
          return;
        }
        const mapped: LiveAvailabilityDay[] = data.days
          .filter((d) => d.slots.length > 0)
          .map((d) => {
            const dt = new Date(`${d.date}T00:00:00.000Z`);
            const weekday = dt.toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" }).toUpperCase();
            const dayNum = dt.getUTCDate();
            const monthLabel = dt.toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" });
            const mappedSlots = d.slots.map((iso) => ({
              time: new Date(iso).toLocaleTimeString("en-GB", {
                hour: "2-digit",
                minute: "2-digit",
                hour12: false,
                timeZone: "UTC",
              }),
              available: true,
              booked: false,
              iso,
            }));
            return {
              id: d.date,
              weekday,
              dayNum,
              monthLabel,
              freeCount: mappedSlots.length,
              slots: mappedSlots,
            };
          });
        setLiveSlotResult({ serviceId: activeRealServiceId, days: mapped });
      })
      .catch(() => {
        if (!cancelled) setLiveSlotResult({ serviceId: activeRealServiceId, days: [] });
      });
    return () => {
      cancelled = true;
    };
  }, [activeRealServiceId]);

  const liveDays =
    activeRealServiceId && liveSlotResult?.serviceId === activeRealServiceId
      ? liveSlotResult.days
      : null;
  const liveSlotsLoading = Boolean(activeRealServiceId) && liveDays === null;

  const mockAvailability = React.useMemo<LiveAvailabilityDay[]>(() => {
    return provider.availability.map((day) => {
      const slots = day.slots.map((slot) => {
        const booked = isSlotBooked(day, slot.time, allBookedSlots);
        return {
          ...slot,
          booked,
          available:
            slot.available &&
            !booked &&
            isSlotAtLeast24HoursAway(day.id, slot.time, nowMinuteMs),
        };
      });
      return {
        ...day,
        slots,
        freeCount: slots.filter((s) => s.available).length,
      };
    });
  }, [provider.availability, nowMinuteMs, allBookedSlots]);

  const effectiveAvailability: LiveAvailabilityDay[] =
    liveDays ?? (activeRealServiceId ? [] : mockAvailability);
  const defaultDayId =
    effectiveAvailability.find((day) => day.freeCount > 0)?.id ??
    effectiveAvailability[0]?.id ??
    "";

  // U18: wire heart button to real favourites API when a vendorProfileId is provided.
  const {
    saved: isSaved,
    loading: savingLoading,
    toggle: toggleFavourite,
  } = useFavourite(vendorProfileId ?? "", initialSaved || Boolean(provider.defaultSaved));
  const [signInPromptOpen, setSignInPromptOpen] = React.useState(false);
  const [reportingReviewId, setReportingReviewId] = React.useState<string | null>(null);
  const [selectedDayId, setSelectedDayId] = React.useState<string>(defaultDayId);
  const [selectedTime, setSelectedTime] = React.useState<string | null>(null);
  const [bookingConfirmed, setBookingConfirmed] = React.useState(false);
  const [bookingHint, setBookingHint] = React.useState<string | null>(null);
  const [quoteOpen, setQuoteOpen] = React.useState(false);

  const [messageOpen, setMessageOpen] = React.useState(false);
  const [messageText, setMessageText] = React.useState("");
  const [messageSending, setMessageSending] = React.useState(false);
  const [messageError, setMessageError] = React.useState<string | null>(null);
  const [messageSent, setMessageSent] = React.useState(false);
  const [checkoutInvoice, setCheckoutInvoice] = React.useState<DemoInvoice | null>(null);
  const [checkoutOpen, setCheckoutOpen] = React.useState(false);

  const [childFirstName, setChildFirstName] = React.useState("");
  const [childAgeYears, setChildAgeYears] = React.useState("");
  const [guardianName, setGuardianName] = React.useState("");
  const [emergencyPhone, setEmergencyPhone] = React.useState("");
  const [parentalConsent, setParentalConsent] = React.useState(false);

  const isDemoChildcare =
    (provider.categorySlug === "childcare-babysitting" ||
      provider.categorySlug === "childcare-family") &&
    !selectedOffering?.isRealService;

  function handleOpenQuote() {
    if (!user) {
      setSignInPromptOpen(true);
      return;
    }
    setQuoteOpen(true);
  }

  function handleReportReview(reviewId: string) {
    if (!user) {
      setSignInPromptOpen(true);
      return;
    }
    setReportingReviewId(reviewId);
  }
  const activeDay =
    effectiveAvailability.find((day) => day.id === selectedDayId) ??
    effectiveAvailability[0];
  const selectedSlotIso = React.useMemo(() => {
    if (!activeDay || !selectedTime) return null;
    const match = activeDay.slots.find((s) => s.time === selectedTime);
    return match?.iso ?? null;
  }, [activeDay, selectedTime]);

  const selectedPricing = selectedOffering
    ? getDiscountedOfferingPrice(
        selectedOffering,
        activeServiceOffer,
        provider.offerings.length,
      )
    : null;
  const bookingFee = selectedPricing
    ? Math.round(selectedPricing.effectivePrice * 0.1 * 100) / 100
    : 0;
  const totalAmount = selectedPricing
    ? selectedPricing.effectivePrice + bookingFee
    : 0;

  const maxBreakdownCount = Math.max(
    1,
    ...provider.ratingBreakdown.map((item) => item.count),
  );

  function scrollToSection(id: string) {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  function handleSelectDay(dayId: string) {
    setSelectedDayId(dayId);
    setSelectedTime(null);
    setBookingConfirmed(false);
    setBookingHint(null);
  }

  function handleBookAndPay() {
    if (!selectedOffering) {
      setBookingHint("First choose a service from the list on the left.");
      scrollToSection("services-menu");
      return;
    }
    if (!selectedTime) {
      setBookingHint("Now pick an available day and time slot.");
      scrollToSection("availability");
      return;
    }
    if (!activeDay || !isSlotAtLeast24HoursAway(activeDay.id, selectedTime, nowMinuteMs)) {
      setBookingHint("Bookings require at least 24 hours' notice. Please choose a later slot.");
      scrollToSection("availability");
      return;
    }
    if (isSlotBooked(activeDay, selectedTime, allBookedSlots)) {
      setBookingHint("That date and time slot has already been booked. Please choose another slot.");
      scrollToSection("availability");
      return;
    }
    if (isDemoChildcare) {
      if (
        !childFirstName.trim() ||
        !childAgeYears.trim() ||
        !guardianName.trim() ||
        !emergencyPhone.trim() ||
        !parentalConsent
      ) {
        setBookingHint(
          "Please complete all Childcare Details fields and confirm parental consent before continuing to payment.",
        );
        return;
      }
    }
    setBookingHint(null);
    const dateLabel = activeDay
      ? `${activeDay.weekday} ${activeDay.dayNum} ${activeDay.monthLabel} · ${selectedTime}`
      : selectedTime;
    const effectivePrice = selectedPricing?.effectivePrice ?? selectedOffering.price;
    const subtotalMinor = Math.round(effectivePrice * 100);

    if (activeServiceOffer) {
      const updated = updateServiceOfferBookingDetails(activeServiceOffer.id, {
        title: selectedOffering.name,
        agreedDate: dateLabel,
        agreedLocation: `${provider.area}, Manchester`,
        subtotalMinor,
      });
      if (updated) {
        setCheckoutInvoice(updated);
        setCheckoutOpen(true);
        return;
      }
    }

    const conv = startOrGetConversation({
      kind: "service",
      providerName: provider.name,
      providerSlug: provider.id,
      providerUserId: provider.ownerUserId,
      listingTitle: selectedOffering.name,
      area: provider.area,
      customerName: currentUserName,
    });
    const inv = createInvoiceAndSend({
      conversationId: conv.id,
      kind: "service",
      providerName: provider.name,
      customerName: currentUserName,
      title: selectedOffering.name,
      subtotalMinor,
      agreedDate: dateLabel,
      agreedLocation: `${provider.area}, Manchester`,
      messageText: `Direct booking created for ${selectedOffering.name} (${dateLabel} in ${provider.area}).`,
      onError: (msg) => {
        setCheckoutOpen(false);
        setCheckoutInvoice(null);
        setBookingHint(msg);
        scrollToSection("availability");
      },
    });
    setCheckoutInvoice(inv);
    setCheckoutOpen(true);
  }

  async function handleSendMessage(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!messageText.trim() || messageSending) return;
    if (!user) {
      setSignInPromptOpen(true);
      return;
    }
    setMessageSending(true);
    setMessageError(null);
    const result = await startOrGetConversationAsync({
      kind: "service",
      providerName: provider.name,
      providerSlug: provider.id,
      providerUserId: provider.ownerUserId,
      listingTitle: selectedOffering?.name ?? provider.offerings[0]?.name ?? provider.tagline,
      area: provider.area,
      customerName: currentUserName,
      initialMessage: messageText.trim(),
    });
    setMessageSending(false);
    if (!result.ok) {
      setMessageError(result.error);
      return;
    }
    setMessageSent(true);
    setMessageText("");
    router.push(`/messages?thread=${encodeURIComponent(result.conversation.id)}`);
  }

  return (
    <div className="mx-auto w-full max-w-[1240px] px-4 py-6 sm:px-6 lg:px-8 lg:py-9">
      {/* Breadcrumb back link */}
      <nav
        aria-label="Breadcrumb"
        className="flex flex-wrap items-center gap-2 text-[13px] text-mut"
      >
        <Link
          href="/services"
          className="inline-flex items-center gap-1.5 font-semibold text-leaf-700 transition-colors hover:text-leaf-900"
        >
          <ArrowLeft className="size-4" strokeWidth={1.85} aria-hidden="true" />
          <span>All Manchester services</span>
        </Link>
        <span aria-hidden="true">/</span>
        <span>{provider.categoryLabel}</span>
      </nav>

      {/* Top Provider Summary Card */}
      <motion.section
        {...headerReveal}
        aria-label="Provider summary"
        className="mt-4 overflow-hidden rounded-[22px] border border-line bg-surface shadow-soft"
      >
        <div
          aria-hidden="true"
          className="h-[3px] w-full"
          style={{ background: "var(--sv-kente)" }}
        />

        <div className="flex flex-col gap-5 p-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-5">
            <div
              className={cn(
                "flex size-16 shrink-0 items-center justify-center rounded-[16px] font-serif text-[22px] font-bold text-cream shadow-sm",
                provider.avatarColorClass,
              )}
            >
              {provider.initials}
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="font-serif text-[clamp(1.6rem,2.7vw,2.1rem)] leading-tight font-semibold tracking-[-0.02em] text-ink">
                  {provider.name}
                </h1>

                {provider.verified && !isSampleProfile ? (
                  <VerificationBadgePopover
                    enhanced={Boolean(provider.enhancedChecks)}
                    variant="gold"
                    label="Verified"
                  />
                ) : isSampleProfile ? (
                  <span className="inline-flex items-center rounded-full bg-surface-2 px-2.5 py-0.5 text-[11.5px] font-semibold text-mut">
                    Sample profile
                  </span>
                ) : null}

                {provider.enhancedChecks && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-leaf-200 bg-leaf-50 px-2.5 py-0.5 text-[11.5px] font-semibold text-leaf-800">
                    <ShieldCheck
                      className="size-3.5 text-leaf-600"
                      strokeWidth={2}
                      aria-hidden="true"
                    />
                    <span>Enhanced DBS</span>
                  </span>
                )}
              </div>

              <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13.5px] text-mut">
                <span>{provider.categoryLabel}</span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-ink-2">
                  <MapPin
                    className="size-3.5 text-leaf-600"
                    strokeWidth={1.8}
                    aria-hidden="true"
                  />
                  <span>{provider.area}, Manchester</span>
                </span>
                <span aria-hidden="true">·</span>
                <span>{provider.joinedLabel}</span>
              </p>

              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-ink-2 tabular-nums">
                <span className="inline-flex items-center gap-1">
                  <Star
                    className="size-3.5 fill-gold-500 text-gold-500"
                    aria-hidden="true"
                  />
                  <span className="font-bold text-ink">
                    {provider.rating.toFixed(1)}
                  </span>
                  <span className="text-mut">({provider.reviews})</span>
                </span>

                <span className="inline-flex items-center gap-1.5 text-mut">
                  <CheckCircle2
                    className="size-3.5 text-leaf-600"
                    strokeWidth={1.85}
                    aria-hidden="true"
                  />
                  <span>
                    <strong className="font-semibold text-ink">
                      {provider.completedBookings}
                    </strong>{" "}
                    bookings completed
                  </span>
                </span>

                <span className="inline-flex items-center gap-1.5 text-mut">
                  <Clock
                    className="size-3.5 text-leaf-600"
                    strokeWidth={1.85}
                    aria-hidden="true"
                  />
                  <span>{provider.responseTime}</span>
                </span>
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2.5 self-start sm:self-center">
            <motion.button
              type="button"
              whileTap={{ scale: 0.9 }}
              aria-pressed={isSaved}
              aria-label={
                isSaved
                  ? `Remove ${provider.name} from saved`
                  : `Save ${provider.name}`
              }
              onClick={() => {
                if (!user) {
                  setSignInPromptOpen(true);
                  return;
                }
                void toggleFavourite();
              }}
              disabled={savingLoading}
              className={cn(
                "flex size-10 cursor-pointer items-center justify-center rounded-full border transition-colors",
                isSaved
                  ? "border-red/25 bg-blush/35 text-red"
                  : "border-line-2 bg-surface text-mut hover:border-leaf-700 hover:text-red",
              )}
            >
              <HeartPulse active={isSaved}>
                <Heart
                  className={cn("size-4.5", isSaved && "fill-red")}
                  strokeWidth={1.85}
                  aria-hidden="true"
                />
              </HeartPulse>
            </motion.button>

            {isOwner ? (
              <Link
                href="/messages"
                className="inline-flex items-center gap-2 rounded-full border border-leaf-200 bg-mint/40 px-4 py-2 text-xs font-semibold text-mint-d"
              >
                <span>Your listing · View customer enquiries</span>
              </Link>
            ) : (
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                aria-expanded={messageOpen}
                onClick={() => {
                  setMessageOpen((prev) => !prev);
                  setMessageSent(false);
                }}
                className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-line-2 bg-surface px-4 py-2 text-[13.5px] font-semibold text-ink transition-colors hover:border-leaf-700 hover:bg-surface-2"
              >
                <MessageSquare
                  className="size-4 text-leaf-700"
                  strokeWidth={1.85}
                  aria-hidden="true"
                />
                <span>Message</span>
              </motion.button>
            )}
          </div>
        </div>

        {/* Inline Message Panel */}
        <AnimatePresence initial={false}>
          {messageOpen && (
            <motion.div
              initial={reduce ? { opacity: 0 } : { opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={reduce ? { opacity: 0 } : { opacity: 0, height: 0 }}
              transition={APPLE_SPRING_SNAPPY}
              className="overflow-hidden border-t border-line bg-surface-2/80"
            >
              <div className="px-6 py-4">
                {messageSent ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[13.5px]">
                    <p className="inline-flex items-center gap-2 font-medium text-leaf-800">
                      <CheckCircle2
                        className="size-4 text-leaf-600"
                        aria-hidden="true"
                      />
                      <span>
                        Message sent to {provider.name} — usually responds{" "}
                        {provider.responseTime.replace("Replies ", "within ")}.
                      </span>
                    </p>
                    <button
                      type="button"
                      onClick={() => setMessageSent(false)}
                      className="cursor-pointer text-[12.5px] font-semibold text-leaf-700 underline underline-offset-4 hover:text-leaf-900"
                    >
                      Send another note
                    </button>
                  </div>
                ) : (
                  <>
                  <form
                    onSubmit={(e) => void handleSendMessage(e)}
                    className="flex flex-col gap-2.5 sm:flex-row sm:items-center"
                  >
                    <input
                      type="text"
                      value={messageText}
                      onChange={(e) => setMessageText(e.target.value)}
                      placeholder={`Ask ${provider.name} about availability, dietary options, or custom requests…`}
                      aria-label={`Message ${provider.name}`}
                      className="min-w-0 flex-1 rounded-full border border-line-2 bg-surface px-4 py-2 text-[13.5px] text-ink placeholder:text-mut focus:border-leaf-700 focus:outline-none"
                    />
                    <motion.button
                      type="submit"
                      disabled={messageSending}
                      whileTap={{ scale: 0.96 }}
                      className="shrink-0 cursor-pointer rounded-full bg-leaf-900 px-5 py-2 text-[13px] font-semibold text-cream transition-colors hover:bg-leaf-800 disabled:opacity-60"
                    >
                      {messageSending ? "Sending…" : "Send enquiry"}
                    </motion.button>
                  </form>
                  {messageError && (
                    <p className="mt-2 text-[12.5px] font-medium text-blush-d">
                      {messageError}
                    </p>
                  )}
                  </>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.section>

      {/* Main 2-Column Content & Sticky Booking Sidebar */}
      <div className="mt-6 grid grid-cols-1 items-start gap-6 lg:grid-cols-[1fr_360px]">
        {/* Left Column */}
        <div className="flex flex-col gap-6">
          {/* About Card */}
          <section
            aria-labelledby="about-heading"
            className="rounded-[20px] border border-line bg-surface p-6 shadow-soft"
          >
            <h2
              id="about-heading"
              className="font-serif text-[20px] font-semibold text-ink"
            >
              About
            </h2>
            {provider.photos && provider.photos.length > 0 ? (
              <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {provider.photos.map((src, idx) => (
                  <div
                    key={`${idx}-${src.slice(0, 20)}`}
                    className="relative aspect-[4/3] overflow-hidden rounded-xl border border-line"
                  >
                    <Image
                      src={src}
                      alt={`${provider.tagline} photo ${idx + 1}`}
                      fill
                      unoptimized
                      className="object-cover"
                    />
                  </div>
                ))}
              </div>
            ) : null}
            <p className="mt-3 max-w-[68ch] text-[14.5px] leading-relaxed text-ink-2">
              {provider.about}
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              {provider.tags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-full border border-line bg-surface-2 px-3 py-1 text-[12px] font-medium text-ink-2"
                >
                  {tag}
                </span>
              ))}
              {isSampleProfile ? (
                <span className="inline-flex items-center rounded-full bg-surface-2 px-3 py-1 text-[12px] font-medium text-mut">
                  Illustrative sample profile
                </span>
              ) : (
                <VerificationBadgePopover
                  enhanced={Boolean(provider.enhancedChecks)}
                  variant="leaf"
                  label="ID verified"
                />
              )}
              {provider.enhancedChecks && (
                <span className="inline-flex items-center gap-1 rounded-full border border-leaf-200 bg-leaf-50 px-3 py-1 text-[12px] font-semibold text-leaf-800">
                  <ShieldCheck
                    className="size-3.5 text-leaf-600"
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                  <span>Enhanced DBS &amp; Ofsted</span>
                </span>
              )}
            </div>
          </section>

          {/* Personal Chat Discount Banner */}
          {activeServiceOffer && !isOwner ? (
            <div className="rounded-[18px] border border-gold-400/60 bg-gold-50 px-5 py-4 shadow-soft">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-gold-100 px-2.5 py-0.5 text-[11px] font-bold text-gold-ink">
                  <Sparkles className="size-3.5 text-gold-600" aria-hidden="true" />
                  <span>Personal chat discount</span>
                </span>
                <Link
                  href={`/messages?thread=${encodeURIComponent(activeServiceOffer.conversationId)}`}
                  className="text-xs font-semibold text-leaf-800 underline underline-offset-2 hover:text-leaf-900"
                >
                  View in chat
                </Link>
              </div>
              <p className="mt-2 text-[13.5px] leading-relaxed text-ink-2">
                Your agreed discount from <strong>{provider.name}</strong> (
                {activeServiceOffer.discountNote || "Personal offer"}) is active for your account.
                Pick your service, day, and time below to book at your discounted price.
              </p>
            </div>
          ) : null}

          {/* Services & Prices Card */}
          <section
            id="services-menu"
            aria-labelledby="services-prices-heading"
            className="scroll-mt-[calc(var(--sv-hdr-h)+20px)] rounded-[20px] border border-line bg-surface p-6 shadow-soft"
          >
            <h2
              id="services-prices-heading"
              className="font-serif text-[20px] font-semibold text-ink"
            >
              Services &amp; prices
            </h2>

            <div className="mt-4 flex flex-col gap-3">
              {provider.offerings.map((offering) => {
                const isSelected = selectedOfferingId === offering.id;
                const pricing = getDiscountedOfferingPrice(
                  offering,
                  activeServiceOffer,
                  provider.offerings.length,
                );
                return (
                  <div
                    key={offering.id}
                    className={cn(
                      "flex flex-col justify-between gap-4 rounded-[16px] border p-4 transition-colors sm:flex-row sm:items-center",
                      isSelected
                        ? "border-leaf-700 bg-gold-50/65 shadow-xs"
                        : "border-line bg-surface hover:border-line-2",
                    )}
                  >
                    <div className="min-w-0">
                      <h3 className="text-[15px] font-semibold text-ink">
                        {offering.name}
                      </h3>
                      <p className="mt-1 text-[13px] leading-snug text-mut">
                        {offering.description}
                      </p>
                      <p className="mt-2 inline-flex items-center gap-1 text-[12px] text-mut">
                        <Clock
                          className="size-3.5 text-leaf-600"
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                        <span>{offering.duration}</span>
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center justify-between gap-3 sm:flex-col sm:items-end">
                      <div className="flex items-center gap-2">
                        {pricing.hasDiscount ? (
                          <>
                            <span className="rounded-full bg-mint px-2 py-0.5 text-[10.5px] font-bold text-mint-d">
                              Your offer
                            </span>
                            <span className="text-[13px] text-mut line-through tabular-nums">
                              {formatGBP(pricing.originalPrice)}
                            </span>
                            <span className="font-serif text-[17.5px] font-bold text-leaf-800 tabular-nums">
                              {formatGBP(pricing.effectivePrice)}
                            </span>
                          </>
                        ) : (
                          <span className="font-serif text-[17.5px] font-bold text-ink tabular-nums">
                            {formatGBP(offering.price)}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => {
                          setSelectedOfferingId(offering.id);
                          setBookingConfirmed(false);
                          setBookingHint(null);
                        }}
                        className={cn(
                          "inline-flex cursor-pointer items-center gap-1.5 rounded-full px-4 py-1.5 text-[12.5px] font-semibold transition-colors",
                          isSelected
                            ? "bg-linear-to-b from-grad-gold-1 to-grad-gold-2 font-bold text-gold-ink shadow-xs"
                            : "bg-leaf-900 text-cream hover:bg-leaf-800",
                        )}
                      >
                        {isSelected && (
                          <Check
                            className="size-3.5"
                            strokeWidth={2.25}
                            aria-hidden="true"
                          />
                        )}
                        <span>{isSelected ? "Selected" : "Select"}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Availability Card */}
          <section
            id="availability"
            aria-labelledby="availability-heading"
            className="scroll-mt-[calc(var(--sv-hdr-h)+20px)] rounded-[20px] border border-line bg-surface p-6 shadow-soft"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2
                id="availability-heading"
                className="font-serif text-[20px] font-semibold text-ink"
              >
                Availability
              </h2>
              {activeDay && (
                <p className="text-[12.5px] font-medium text-mut">
                  {activeDay.weekday} {activeDay.dayNum} {activeDay.monthLabel}
                </p>
              )}
            </div>

            {/* Horizontal scrollable day strip */}
            {liveSlotsLoading ? (
              <div className="mt-4 flex gap-2 overflow-hidden pb-2.5">
                {Array.from({ length: 6 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="h-[74px] min-w-[66px] shrink-0 animate-pulse rounded-[14px] bg-surface-2"
                  />
                ))}
              </div>
            ) : effectiveAvailability.length === 0 ? (
              <p className="mt-4 rounded-[12px] border border-line bg-surface-2 px-4 py-3 text-[13px] text-mut">
                No bookable slots in the next 60 days. Request a custom quote or message this provider to arrange a time.
              </p>
            ) : (
            <div className="mt-4 flex gap-2 overflow-x-auto pb-2.5">
              {effectiveAvailability.map((day) => {
                const isSelected = activeDay?.id === day.id;
                const isUnavailable = day.freeCount === 0;

                return (
                  <motion.button
                    key={day.id}
                    type="button"
                    disabled={isUnavailable}
                    aria-pressed={isSelected}
                    whileTap={isUnavailable ? undefined : { scale: 0.95 }}
                    onClick={() => handleSelectDay(day.id)}
                    className={cn(
                      "relative z-[1] flex min-w-[66px] shrink-0 flex-col items-center rounded-[14px] border px-2.5 py-2.5 text-center transition-colors",
                      isUnavailable
                        ? "cursor-not-allowed border-line/70 bg-surface-2/60 text-mut/50"
                        : isSelected
                          ? "cursor-pointer border-transparent text-ink"
                          : "cursor-pointer border-line bg-surface text-ink hover:border-leaf-700",
                    )}
                  >
                    {isSelected && (
                      <motion.span
                        layoutId="availability-day-ring"
                        transition={APPLE_SPRING_SNAPPY}
                        className="absolute inset-0 -z-[1] rounded-[14px] border border-gold-500 bg-gold-50 shadow-xs ring-1 ring-gold-400/50"
                      />
                    )}
                    <span className="text-[10.5px] font-bold tracking-[0.06em] uppercase text-mut">
                      {day.weekday}
                    </span>
                    <span className="mt-0.5 font-serif text-[19px] leading-tight font-bold tabular-nums">
                      {day.dayNum}
                    </span>
                    <span
                      className={cn(
                        "mt-0.5 text-[11px] font-medium tabular-nums",
                        isUnavailable ? "text-mut/60" : "text-leaf-700",
                      )}
                    >
                      {day.freeCount === 0 ? "—" : `${day.freeCount} free`}
                    </span>
                  </motion.button>
                );
              })}
            </div>
            )}

            {/* Subtle scrollbar indicator bar */}
            <div
              aria-hidden="true"
              className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-surface-2"
            >
              <div className="h-full w-3/5 rounded-full bg-leaf-700" />
            </div>

            {/* Time slot selector buttons */}
            {activeDay && (
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={activeDay.id}
                  initial={reduce ? { opacity: 0 } : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduce ? { opacity: 0 } : { opacity: 0, y: -4 }}
                  transition={{ duration: 0.18 }}
                  className="mt-4 flex flex-wrap gap-2"
                >
                  {activeDay.slots.map((slot) => {
                    const isChosen = selectedTime === slot.time;
                    return (
                      <motion.button
                        key={slot.time}
                        type="button"
                        disabled={!slot.available}
                        aria-pressed={isChosen}
                        title={slot.booked ? "Already booked" : undefined}
                        whileTap={slot.available ? { scale: 0.94 } : undefined}
                        onClick={() => {
                          setSelectedTime(slot.time);
                          setBookingConfirmed(false);
                          setBookingHint(null);
                        }}
                        className={cn(
                          "min-w-[82px] rounded-[11px] border px-3.5 py-2 text-[13px] font-semibold transition-colors tabular-nums",
                          !slot.available
                            ? "cursor-not-allowed border-line/60 bg-surface-2/60 text-mut/45 line-through"
                            : isChosen
                              ? "cursor-pointer border-leaf-900 bg-leaf-900 text-cream shadow-xs"
                              : "cursor-pointer border-line-2 bg-surface text-ink hover:border-leaf-700 hover:bg-surface-2",
                        )}
                      >
                        {slot.time}
                      </motion.button>
                    );
                  })}
                </motion.div>
              </AnimatePresence>
            )}

            <p className="mt-4 flex items-center gap-1.5 text-[12px] text-mut">
              <Clock
                className="size-3.5 text-leaf-600"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span>Bookings need 24h notice · times shown in your timezone</span>
            </p>
          </section>

          {/* Location & Service Area Placeholder Map Card */}
          <section
            aria-labelledby="location-heading"
            className="rounded-[20px] border border-line bg-surface p-6 shadow-soft"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2
                id="location-heading"
                className="font-serif text-[20px] font-semibold text-ink"
              >
                Location &amp; service area
              </h2>
              <span className="rounded-full bg-surface-2 px-2.5 py-1 text-[11.5px] font-medium text-mut">
                Approximate area
              </span>
            </div>

            <div className="mt-4 overflow-hidden rounded-[16px]">
              <LeafletServiceMap
                providerName={provider.name}
                area={provider.area}
                address={provider.address}
                lat={provider.lat}
                lng={provider.lng}
              />
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[13px]">
              <p className="inline-flex items-center gap-1.5 font-medium text-ink-2">
                <MapPin
                  className="size-3.5 shrink-0 text-leaf-600"
                  strokeWidth={1.8}
                  aria-hidden="true"
                />
                <span>
                  {provider.address
                    ? provider.address
                    : `${provider.area}, Manchester · ${provider.serviceRadiusLabel}`}
                </span>
              </p>
              <p className="text-[12px] text-mut">
                {provider.address
                  ? "Pinned location provided by vendor"
                  : "Exact address shared after booking confirmation"}
              </p>
            </div>
          </section>

          {/* Reviews Card */}
          <section
            aria-labelledby="reviews-heading"
            className="rounded-[20px] border border-line bg-surface p-6 shadow-soft"
          >
            <h2
              id="reviews-heading"
              className="font-serif text-[20px] font-semibold text-ink"
            >
              Reviews
            </h2>
            {isSampleProfile ? (
              <p className="mt-1 text-xs text-mut">
                Illustrative sample profile — real verified reviews and booking counts appear on
                live Servyn provider listings.
              </p>
            ) : null}

            <div className="mt-4 grid grid-cols-1 items-center gap-6 sm:grid-cols-[136px_1fr]">
              <div>
                <p className="font-serif text-[44px] leading-none font-bold text-ink tabular-nums">
                  {provider.rating.toFixed(1)}
                </p>
                <div className="mt-2 flex items-center gap-0.5" aria-hidden="true">
                  {STARS.map((index) => (
                    <Star
                      key={index}
                      className="size-3.5 fill-gold-500 text-gold-500"
                    />
                  ))}
                </div>
                <p className="mt-1 text-[12.5px] text-mut tabular-nums">
                  {provider.reviews} reviews
                </p>
              </div>

              <div className="flex flex-col gap-2">
                {provider.ratingBreakdown.map((row) => {
                  const pct = Math.round((row.count / maxBreakdownCount) * 100);
                  return (
                    <div
                      key={row.stars}
                      className="flex items-center gap-2.5 text-[12px]"
                    >
                      <span className="inline-flex w-7 items-center gap-0.5 font-semibold text-ink-2 tabular-nums">
                        <span>{row.stars}</span>
                        <Star
                          className="size-3 fill-gold-500 text-gold-500"
                          aria-hidden="true"
                        />
                      </span>
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-surface-2">
                        <motion.div
                          initial={reduce ? false : { scaleX: 0 }}
                          whileInView={{ scaleX: 1 }}
                          viewport={{ once: true, amount: 0.2 }}
                          transition={{
                            type: "spring",
                            bounce: 0,
                            duration: 0.55,
                          }}
                          className="h-full origin-left rounded-full bg-linear-to-r from-grad-gold-1 to-grad-gold-2"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="w-8 text-right text-mut tabular-nums">
                        {row.count}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="mt-6 flex flex-col gap-4 border-t border-line pt-5">
              {provider.reviewList.map((review) => (
                <div key={review.id} className="flex items-start gap-3">
                  <span
                    className={cn(
                      "flex size-9 shrink-0 items-center justify-center rounded-full font-serif text-[12.5px] font-bold text-cream",
                      review.avatarClass,
                    )}
                  >
                    {review.initials}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[13.5px] font-semibold text-ink">
                          {review.author}
                        </span>
                        <div
                          className="flex items-center gap-0.5"
                          aria-label={`${review.rating} out of 5 stars`}
                        >
                          {STARS.map((index) => (
                            <Star
                              key={index}
                              className="size-3 fill-gold-500 text-gold-500"
                              aria-hidden="true"
                            />
                          ))}
                        </div>
                        <span className="text-[12px] text-mut">
                          {review.timeAgo}
                        </span>
                      </div>
                      {!isSampleProfile && review.id && (
                        <button
                          type="button"
                          onClick={() => handleReportReview(review.id)}
                          className="inline-flex cursor-pointer items-center gap-1 text-[11.5px] font-medium text-mut transition-colors hover:text-ink"
                        >
                          <Flag className="size-3" aria-hidden="true" />
                          <span>Report</span>
                        </button>
                      )}
                    </div>
                    <p className="mt-1 text-[13.5px] leading-relaxed text-ink-2">
                      {review.comment}
                    </p>
                    {review.vendorReply && (
                      <div className="ml-12 mt-2 rounded-md border border-line bg-surface-2 px-3 py-2.5">
                        <p className="text-[11.5px] font-semibold not-italic text-leaf-700">
                          Response from {provider.name}
                          {review.vendorRepliedAt && (
                            <span className="ml-1 font-normal text-mut">
                              · {new Date(review.vendorRepliedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                            </span>
                          )}
                        </p>
                        <p className="mt-1 text-[13px] italic text-ink-2">{review.vendorReply}</p>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <p className="mt-5 flex items-center gap-1.5 text-[12px] text-mut">
              <ShieldCheck
                className="size-3.5 shrink-0 text-leaf-600"
                strokeWidth={1.85}
                aria-hidden="true"
              />
              <span>
                Reviews come from completed bookings only and are moderated.
              </span>
            </p>
          </section>
        </div>

        {/* Sticky Dark Emerald Booking Sidebar */}
        <aside
          aria-label="Booking summary"
          className="overflow-hidden rounded-[22px] border border-cream/10 bg-leaf-900 p-6 text-cream shadow-lift lg:sticky lg:top-[calc(var(--sv-hdr-h)+20px)]"
          style={{ backgroundImage: "var(--sv-diamond-pattern)" }}
        >
          <h2 className="font-serif text-[22px] font-semibold text-gold-300">
            Book this provider
          </h2>

          <AnimatePresence mode="wait" initial={false}>
          {bookingConfirmed && selectedOffering && activeDay && selectedTime ? (
            <motion.div
              key="confirmed"
              initial={reduce ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={reduce ? { opacity: 0 } : { opacity: 0, y: -6 }}
              transition={APPLE_SPRING_SNAPPY}
              className="mt-4"
            >
              <div className="rounded-[16px] border border-leaf-400/35 bg-leaf-950/60 p-4">
                <p className="inline-flex items-center gap-2 text-[14px] font-bold text-gold-300">
                  <CheckCircle2
                    className="size-4.5 text-leaf-300"
                    aria-hidden="true"
                  />
                  <span>Booking request confirmed</span>
                </p>
                <p className="mt-1 text-[12px] text-cream-75 tabular-nums">
                  Reference #SV-4821 · Demo checkout (no charge)
                </p>

                <dl className="mt-3.5 flex flex-col gap-2 border-t border-cream-line pt-3 text-[13px]">
                  <div className="flex justify-between gap-3">
                    <dt className="text-cream-60">Service</dt>
                    <dd className="text-right font-semibold text-cream">
                      {selectedOffering.name}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-cream-60">When</dt>
                    <dd className="font-semibold text-cream tabular-nums">
                      {activeDay.weekday} {activeDay.dayNum}{" "}
                      {activeDay.monthLabel} · {selectedTime}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-cream-60">Protected total</dt>
                    <dd className="font-serif text-[16px] font-bold text-gold-300 tabular-nums">
                      {formatGBP(totalAmount)}
                    </dd>
                  </div>
                </dl>
              </div>

              <button
                type="button"
                onClick={() => setBookingConfirmed(false)}
                className="mt-4 w-full cursor-pointer rounded-full border border-cream/20 py-2.5 text-[13px] font-semibold text-cream-85 transition-colors hover:bg-cream/10 hover:text-cream"
              >
                Change service or slot
              </button>
            </motion.div>
          ) : (
            <motion.div
              key="selector"
              initial={reduce ? { opacity: 0 } : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduce ? { opacity: 0 } : { opacity: 0, y: -6 }}
              transition={APPLE_SPRING_SNAPPY}
            >
              <div className="mt-4 flex flex-col gap-2.5 text-[13.5px]">
                <button
                  type="button"
                  onClick={() => scrollToSection("services-menu")}
                  className="flex cursor-pointer items-center justify-between gap-2 text-left transition-colors hover:text-cream"
                >
                  {selectedOffering ? (
                    <span className="inline-flex items-center gap-2 font-semibold text-cream">
                      <Check
                        className="size-4 shrink-0 text-gold-400"
                        strokeWidth={2.25}
                        aria-hidden="true"
                      />
                      <span className="truncate">{selectedOffering.name}</span>
                    </span>
                  ) : (
                    <span className="text-cream-75">
                      1 · Choose a service from the list
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => scrollToSection("availability")}
                  className="flex cursor-pointer items-center justify-between gap-2 text-left transition-colors hover:text-cream"
                >
                  {selectedTime && activeDay ? (
                    <span className="inline-flex items-center gap-2 font-semibold text-cream tabular-nums">
                      <Check
                        className="size-4 shrink-0 text-gold-400"
                        strokeWidth={2.25}
                        aria-hidden="true"
                      />
                      <span>
                        {activeDay.weekday} {activeDay.dayNum}{" "}
                        {activeDay.monthLabel} · {selectedTime}
                      </span>
                    </span>
                  ) : (
                    <span className="text-cream-75">
                      2 · Pick a day and time above
                    </span>
                  )}
                </button>
              </div>

              {selectedOffering && selectedPricing && (
                <div className="mt-4 flex flex-col gap-1.5 border-t border-cream-line pt-3.5 text-[13px] tabular-nums">
                  {selectedPricing.hasDiscount ? (
                    <>
                      <div className="flex items-center justify-between text-cream-60">
                        <span>Original price</span>
                        <span className="line-through">
                          {formatGBP(selectedPricing.originalPrice)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between font-semibold text-gold-300">
                        <span>Personal chat discount</span>
                        <span>-{formatGBP(selectedPricing.savings)}</span>
                      </div>
                      <div className="flex items-center justify-between text-cream-75">
                        <span>Discounted price</span>
                        <span>{formatGBP(selectedPricing.effectivePrice)}</span>
                      </div>
                    </>
                  ) : (
                    <div className="flex items-center justify-between text-cream-75">
                      <span>Service price</span>
                      <span>{formatGBP(selectedOffering.price)}</span>
                    </div>
                  )}
                  <div className="flex items-center justify-between text-cream-75">
                    <span>Protected fee (10%)</span>
                    <span>{formatGBP(bookingFee)}</span>
                  </div>
                  <div className="mt-1 flex items-baseline justify-between border-t border-cream-line pt-2.5">
                    <span className="text-[14px] font-semibold text-cream">
                      Total
                    </span>
                    <span className="font-serif text-[20px] font-bold text-gold-300">
                      {formatGBP(totalAmount)}
                    </span>
                  </div>
                </div>
              )}

              {isDemoChildcare && (
                <div className="mt-4 space-y-2.5 rounded-[12px] border border-cream-line bg-leaf-950/45 p-3.5 text-[12.5px]">
                  <p className="font-semibold text-gold-300">
                    3 · Childcare Details (required)
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={childFirstName}
                      onChange={(e) => setChildFirstName(e.target.value)}
                      placeholder="Child first name"
                      aria-label="Child first name"
                      className="w-full rounded-sm border border-cream-line bg-leaf-950/70 px-2.5 py-1.5 text-[12.5px] text-cream placeholder:text-cream-60 focus:border-gold-400 focus:outline-none"
                    />
                    <input
                      type="number"
                      min={0}
                      max={17}
                      value={childAgeYears}
                      onChange={(e) => setChildAgeYears(e.target.value)}
                      placeholder="Age (yrs)"
                      aria-label="Child age in years"
                      className="w-full rounded-sm border border-cream-line bg-leaf-950/70 px-2.5 py-1.5 text-[12.5px] text-cream placeholder:text-cream-60 focus:border-gold-400 focus:outline-none"
                    />
                  </div>
                  <input
                    type="text"
                    value={guardianName}
                    onChange={(e) => setGuardianName(e.target.value)}
                    placeholder="Parent / guardian full name"
                    aria-label="Parent or guardian full name"
                    className="w-full rounded-sm border border-cream-line bg-leaf-950/70 px-2.5 py-1.5 text-[12.5px] text-cream placeholder:text-cream-60 focus:border-gold-400 focus:outline-none"
                  />
                  <input
                    type="tel"
                    value={emergencyPhone}
                    onChange={(e) => setEmergencyPhone(e.target.value)}
                    placeholder="Emergency contact phone"
                    aria-label="Emergency contact phone"
                    className="w-full rounded-sm border border-cream-line bg-leaf-950/70 px-2.5 py-1.5 text-[12.5px] text-cream placeholder:text-cream-60 focus:border-gold-400 focus:outline-none"
                  />
                  <label className="flex cursor-pointer items-start gap-2 text-[11.5px] leading-snug text-cream-75">
                    <input
                      type="checkbox"
                      checked={parentalConsent}
                      onChange={(e) => setParentalConsent(e.target.checked)}
                      className="mt-0.5 accent-gold-400"
                    />
                    <span>
                      I confirm I am the parent/legal guardian and consent to sharing these childcare details with {provider.name}.
                    </span>
                  </label>
                </div>
              )}

              {bookingHint && (
                <p className="mt-3 rounded-[10px] border border-gold-400/35 bg-leaf-950/60 px-3 py-2 text-[12px] font-medium text-gold-300">
                  {bookingHint}
                </p>
              )}

              {isOwner ? (
                <Link
                  href="/messages"
                  className="mt-5 inline-flex w-full items-center justify-center rounded-full border border-gold-400/40 bg-leaf-950/60 px-5 py-3.5 text-sm font-bold text-gold-300"
                >
                  Your listing · View customer enquiries
                </Link>
              ) : selectedOffering?.isRealService && selectedOffering.bookingModel === "quote" ? (
                <button
                  type="button"
                  onClick={handleOpenQuote}
                  className="mt-5 inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-5 py-3.5 text-[14.5px] font-bold text-gold-ink shadow-gold hover:brightness-[1.03]"
                >
                  <span>Request a quote</span>
                  <ArrowRight className="size-4" strokeWidth={2} aria-hidden="true" />
                </button>
              ) : selectedOffering?.isRealService ? (
                <>
                  <Link
                    href={`/book/${encodeURIComponent(selectedOffering.id)}${selectedSlotIso ? `?slot=${encodeURIComponent(selectedSlotIso)}` : ""}`}
                    className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-5 py-3.5 text-[14.5px] font-bold text-gold-ink shadow-gold hover:brightness-[1.03]"
                  >
                    <span>Book now</span>
                    <ArrowRight className="size-4" strokeWidth={2} aria-hidden="true" />
                  </Link>
                  <button
                    type="button"
                    onClick={handleOpenQuote}
                    className="mt-2.5 inline-flex w-full cursor-pointer items-center justify-center rounded-full border border-gold-400/40 bg-leaf-950/60 px-5 py-3 text-[13.5px] font-semibold text-gold-300 transition-colors hover:border-gold-400/70"
                  >
                    Request a custom quote
                  </button>
                </>
              ) : (
                <>
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.97 }}
                    onClick={handleBookAndPay}
                    className={cn(
                      "mt-5 inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-full px-5 py-3.5 text-[14.5px] font-bold transition-[filter,background-color]",
                      selectedOffering && selectedTime
                        ? "bg-linear-to-b from-grad-gold-1 to-grad-gold-2 text-gold-ink shadow-gold hover:brightness-[1.03]"
                        : "bg-gold-500/45 text-gold-ink/85 hover:bg-gold-500/60",
                    )}
                  >
                    <span>Book &amp; pay</span>
                    <ArrowRight
                      className="size-4"
                      strokeWidth={2}
                      aria-hidden="true"
                    />
                  </motion.button>
                  {Boolean(vendorProfileId) && !isOwner && (
                    <button
                      type="button"
                      onClick={handleOpenQuote}
                      className="mt-2.5 inline-flex w-full cursor-pointer items-center justify-center rounded-full border border-gold-400/40 bg-leaf-950/60 px-5 py-3 text-[13.5px] font-semibold text-gold-300 transition-colors hover:border-gold-400/70"
                    >
                      Request a quote
                    </button>
                  )}
                </>
              )}
            </motion.div>
          )}
          </AnimatePresence>

          {Boolean(vendorProfileId) && !isOwner && (
            <QuoteRequestFormDialog
              open={quoteOpen}
              onOpenChange={setQuoteOpen}
              vendorSlug={provider.id}
              vendorName={provider.name}
              serviceId={selectedOffering?.isRealService ? selectedOffering.id : undefined}
              serviceTitle={selectedOffering?.name ?? provider.name}
            />
          )}

          <div className="mt-5 flex flex-col gap-2.5 border-t border-cream-line pt-4 text-[12px] leading-relaxed text-cream-75">
            <p className="flex items-start gap-2">
              <ShieldCheck
                className="mt-0.5 size-4 shrink-0 text-gold-400"
                strokeWidth={1.85}
                aria-hidden="true"
              />
              <span>
                <strong className="font-semibold text-cream">
                  Protected payment.
                </strong>{" "}
                Held in Stripe and released when you and your provider both confirm, or 48 hours
                after one of you does.{" "}
                <Link
                  href="/#protected-payments"
                  className="font-semibold text-gold-300 underline decoration-gold-300/60 underline-offset-2 hover:text-gold-400"
                >
                  How it works
                </Link>
              </span>
            </p>

            <p className="flex items-start gap-2">
              <RotateCcw
                className="mt-0.5 size-4 shrink-0 text-gold-400"
                strokeWidth={1.85}
                aria-hidden="true"
              />
              <span>
                14-day statutory cancellation right (early-start confirmed at checkout) and free
                cancellation up to 48h before.{" "}
                <Link
                  href="/refunds"
                  className="font-semibold text-gold-300 underline decoration-gold-300/60 underline-offset-2 hover:text-gold-400"
                >
                  Policy
                </Link>
              </span>
            </p>

            {vendorProfileId && !isOwner && (
              <div className="pt-1">
                <Link
                  href={`/report?kind=vendor&id=${encodeURIComponent(vendorProfileId)}&returnUrl=${encodeURIComponent(`/services/${provider.id}`)}`}
                  className="inline-flex items-center gap-1.5 text-[12px] font-medium text-cream-75 underline decoration-cream-line underline-offset-2 transition-colors hover:text-gold-300"
                >
                  <Flag className="size-3.5" aria-hidden="true" />
                  <span>Report this profile</span>
                </Link>
              </div>
            )}
          </div>
          <ReportReviewDialog
            open={reportingReviewId !== null}
            onClose={() => setReportingReviewId(null)}
            reviewId={reportingReviewId ?? ""}
          />
        </aside>
      </div>

      <StripeCheckoutDialog
        invoice={checkoutInvoice}
        open={checkoutOpen}
        onOpenChange={setCheckoutOpen}
        onPaid={() => setBookingConfirmed(true)}
      />

      {/* U18: sign-in prompt for unauthenticated users clicking the heart */}
      <SignInPromptDialog
        open={signInPromptOpen}
        onOpenChange={setSignInPromptOpen}
        redirectUrl={`/services/${encodeURIComponent(provider.id)}`}
      />
    </div>
  );
}
