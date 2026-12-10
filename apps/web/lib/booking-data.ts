import "server-only";
import { getDb } from "@servyn/db";
import {
  createBookingRepository,
  type Booking,
  type BookingEvent,
  type Quote,
} from "@servyn/domain-booking";
import { createVendorRepository, type VendorService } from "@servyn/domain-catalog";
import { createIdentityRepository } from "@servyn/domain-identity";
import { createDisputesRepository } from "@servyn/domain-disputes";
import { createPaymentsRepository, type Payment } from "@servyn/domain-payments";
import { asBookingId, asQuoteId, asUserId, asVendorId } from "@servyn/core";
import { getFeeConfig } from "@/lib/fee-config";

export interface BookingListRow {
  readonly id: string;
  readonly status: Booking["status"];
  readonly bookingModel: Booking["bookingModel"];
  readonly scheduledAt: string;
  readonly durationMinutes: number;
  readonly grossMinor: number;
  readonly customerTotalMinor: number;
  readonly vendorName: string;
  readonly vendorSlug: string;
  readonly serviceTitle: string;
}

export interface BookingDetailView {
  readonly booking: Booking;
  readonly events: BookingEvent[];
  readonly vendorName: string;
  readonly vendorSlug: string;
  readonly vendorUserId: string;
  readonly service: VendorService;
  readonly payment: Payment | null;
  readonly openDisputeReason: string | null;
  /** U16: the booking's dispute (at most one) for navigation to the dispute views. */
  readonly dispute: { id: string; state: string } | null;
  readonly customerTotalMinor: number;
  readonly outstandingRescheduleProposal: string | null;
  readonly outstandingRescheduleActorId: string | null;
}

/** Fee-inclusive customer total for a booking, per the pinned stored amounts. */
export function customerTotalFor(booking: Booking, feeModel: "on_top" | "taken_out"): number {
  return feeModel === "on_top"
    ? booking.grossPrice.amountMinor + booking.platformFee.amountMinor
    : booking.grossPrice.amountMinor;
}

/**
 * Walk booking events in chronological order to find any unconfirmed reschedule proposal.
 * Clears whenever `confirmedAt` is recorded or the booking status changes.
 */
function findOutstandingReschedule(events: ReadonlyArray<BookingEvent>): {
  proposedAt: string | null;
  actorId: string | null;
} {
  let proposedAt: string | null = null;
  let actorId: string | null = null;
  let lastStatus = events[0]?.status;

  for (const e of events) {
    if (e.status !== lastStatus) {
      proposedAt = null;
      actorId = null;
      lastStatus = e.status;
    }
    if (e.metadata?.confirmedAt) {
      proposedAt = null;
      actorId = null;
    } else if (e.metadata?.proposedAt) {
      proposedAt = e.metadata.proposedAt;
      actorId = e.actorId;
    }
  }
  return { proposedAt, actorId };
}

export async function listCustomerBookings(customerId: string): Promise<BookingListRow[]> {
  const db = getDb();
  const bookingRepo = createBookingRepository(db);
  const vendorRepo = createVendorRepository(db);

  const bookings = await bookingRepo.findBookingsByCustomerId(asUserId(customerId));
  if (bookings.length === 0) return [];

  const vendorIds = [...new Set(bookings.map((b) => b.vendorId as string))];
  const serviceIds = [...new Set(bookings.map((b) => b.serviceId as string))];

  const [vendors, services] = await Promise.all([
    Promise.all(vendorIds.map((id) => vendorRepo.findVendorProfileById(id))),
    Promise.all(serviceIds.map((id) => vendorRepo.findServiceById(id))),
  ]);

  const vendorMap = new Map(
    vendors.filter((v): v is NonNullable<typeof v> => v !== null).map((v) => [v.id as string, v]),
  );
  const serviceMap = new Map(
    services.filter((s): s is NonNullable<typeof s> => s !== null).map((s) => [s.id as string, s]),
  );
  const feeModel = getFeeConfig().model;

  return bookings.map((b) => {
    const vendor = vendorMap.get(b.vendorId as string);
    const service = serviceMap.get(b.serviceId as string);
    return {
      id: b.id,
      status: b.status,
      bookingModel: b.bookingModel,
      scheduledAt: b.scheduledAt.toISOString(),
      durationMinutes: b.durationMinutes,
      grossMinor: b.grossPrice.amountMinor,
      customerTotalMinor: customerTotalFor(b, feeModel),
      vendorName: vendor?.businessName ?? "Vendor",
      vendorSlug: vendor?.slug ?? "",
      serviceTitle: service?.title ?? "Service",
    };
  });
}

export async function loadBookingDetail(
  bookingId: string,
  viewer: { userId: string; vendorId?: string },
): Promise<BookingDetailView | null> {
  const db = getDb();
  const bookingRepo = createBookingRepository(db);
  const vendorRepo = createVendorRepository(db);
  const paymentsRepo = createPaymentsRepository(db);

  const disputesRepo = createDisputesRepository(db);

  const booking = await bookingRepo.findBookingById(asBookingId(bookingId));
  if (!booking) return null;

  const isCustomer = booking.customerId === asUserId(viewer.userId);
  const isVendor =
    viewer.vendorId !== undefined && booking.vendorId === asVendorId(viewer.vendorId);
  if (!isCustomer && !isVendor) return null;

  const [events, vendor, service, payment, openDispute, allDisputes] = await Promise.all([
    bookingRepo.findBookingEventsByBookingId(booking.id),
    vendorRepo.findVendorProfileById(booking.vendorId),
    vendorRepo.findServiceById(booking.serviceId),
    paymentsRepo.findPaymentByBookingId(booking.id),
    disputesRepo.findOpenDisputeByBookingId(booking.id),
    disputesRepo.findDisputesByBookingId(booking.id),
  ]);

  if (!service) return null;

  const outstanding = findOutstandingReschedule(events);

  return {
    booking,
    events,
    vendorName: vendor?.businessName ?? "Vendor",
    vendorSlug: vendor?.slug ?? "",
    vendorUserId: vendor?.userId ?? "",
    service,
    payment,
    openDisputeReason: openDispute?.reason ?? null,
    dispute: allDisputes[0]
      ? { id: allDisputes[0].id as string, state: allDisputes[0].state }
      : null,
    customerTotalMinor: customerTotalFor(booking, getFeeConfig().model),
    outstandingRescheduleProposal: outstanding.proposedAt,
    outstandingRescheduleActorId: outstanding.actorId,
  };
}

export interface VendorRequestRow {
  readonly booking: Booking;
  readonly customerName: string;
  readonly serviceTitle: string;
  readonly outstandingRescheduleProposal: string | null;
  readonly proposalFromCustomer: boolean;
  /** U15: payment state for the booking's payment row (null when unpaid). */
  readonly paymentState: string | null;
  /** U15: ISO deadline when the protected payment auto-releases. */
  readonly autoReleaseAtIso: string | null;
}

export async function listVendorRequests(vendorId: string): Promise<VendorRequestRow[]> {
  const db = getDb();
  const bookingRepo = createBookingRepository(db);
  const identityRepo = createIdentityRepository(db);
  const vendorRepo = createVendorRepository(db);
  const paymentsRepo = createPaymentsRepository(db);

  const bookings = await bookingRepo.findBookingsByVendorIdAndStatuses(asVendorId(vendorId), [
    "requested",
    "accepted",
    "confirmed",
    "in_progress",
    "vendor_complete",
  ]);
  if (bookings.length === 0) return [];

  const customerIds = [...new Set(bookings.map((b) => b.customerId))];
  const serviceIds = [...new Set(bookings.map((b) => b.serviceId as string))];

  const [profiles, services, eventLists, paymentList] = await Promise.all([
    Promise.all(customerIds.map((id) => identityRepo.findCustomerProfileByUserId(id))),
    Promise.all(serviceIds.map((id) => vendorRepo.findServiceById(id))),
    Promise.all(bookings.map((b) => bookingRepo.findBookingEventsByBookingId(b.id))),
    Promise.all(bookings.map((b) => paymentsRepo.findPaymentByBookingId(b.id))),
  ]);

  const profileMap = new Map(
    profiles
      .filter((p): p is NonNullable<typeof p> => p !== null)
      .map((p) => [p.userId as string, p]),
  );
  const serviceMap = new Map(
    services.filter((s): s is NonNullable<typeof s> => s !== null).map((s) => [s.id as string, s]),
  );

  const rows: VendorRequestRow[] = bookings.map((b, idx) => {
    const profile = profileMap.get(b.customerId as string);
    const service = serviceMap.get(b.serviceId as string);
    const firstName = profile?.displayName?.trim().split(/\s+/)[0] || "Customer";
    const outstanding = findOutstandingReschedule(eventLists[idx] ?? []);
    const payment = paymentList[idx] ?? null;
    return {
      booking: b,
      customerName: firstName,
      serviceTitle: service?.title ?? "Service",
      outstandingRescheduleProposal: outstanding.proposedAt,
      proposalFromCustomer:
        outstanding.proposedAt !== null && outstanding.actorId === (b.customerId as string),
      paymentState: payment?.state ?? null,
      autoReleaseAtIso: payment?.autoReleaseAt
        ? payment.autoReleaseAt.toISOString()
        : null,
    };
  });

  // Requests first, then in_progress, then awaiting completion, then the rest.
  const rank = (s: Booking["status"]) =>
    s === "requested" ? 0 : s === "in_progress" ? 1 : s === "vendor_complete" ? 2 : 3;
  rows.sort((a, z) => {
    const byRank = rank(a.booking.status) - rank(z.booking.status);
    return byRank !== 0
      ? byRank
      : a.booking.scheduledAt.getTime() - z.booking.scheduledAt.getTime();
  });
  return rows;
}

export interface VendorQuoteRow {
  readonly quote: Quote;
  readonly customerName: string;
}

export async function listVendorQuotes(vendorId: string): Promise<VendorQuoteRow[]> {
  const db = getDb();
  const bookingRepo = createBookingRepository(db);
  const identityRepo = createIdentityRepository(db);
  const quotes = await bookingRepo.findQuotesByVendorId(asVendorId(vendorId));
  if (quotes.length === 0) return [];

  const customerIds = [...new Set(quotes.map((q) => q.customerId))];
  const profiles = await Promise.all(
    customerIds.map((id) => identityRepo.findCustomerProfileByUserId(id)),
  );
  const profileMap = new Map(
    profiles
      .filter((p): p is NonNullable<typeof p> => p !== null)
      .map((p) => [p.userId as string, p]),
  );

  return quotes.map((q) => {
    const profile = profileMap.get(q.customerId as string);
    const firstName = profile?.displayName?.trim().split(/\s+/)[0] || "Customer";
    return { quote: q, customerName: firstName };
  });
}

export interface CustomerQuoteRow {
  readonly quote: Quote;
  readonly vendorName: string;
  readonly vendorSlug: string;
}

export async function listCustomerQuotes(customerId: string): Promise<CustomerQuoteRow[]> {
  const db = getDb();
  const bookingRepo = createBookingRepository(db);
  const vendorRepo = createVendorRepository(db);
  const quotes = await bookingRepo.findQuotesByCustomerId(asUserId(customerId));
  if (quotes.length === 0) return [];

  const vendorIds = [...new Set(quotes.map((q) => q.vendorId as string))];
  const vendors = await Promise.all(
    vendorIds.map((id) => vendorRepo.findVendorProfileById(id)),
  );
  const vendorMap = new Map(
    vendors.filter((v): v is NonNullable<typeof v> => v !== null).map((v) => [v.id as string, v]),
  );

  return quotes.map((quote) => {
    const vendor = vendorMap.get(quote.vendorId as string);
    return {
      quote,
      vendorName: vendor?.businessName ?? "Vendor",
      vendorSlug: vendor?.slug ?? "",
    };
  });
}

export async function loadQuoteForCustomer(
  quoteId: string,
  customerId: string,
): Promise<CustomerQuoteRow | null> {
  const db = getDb();
  const bookingRepo = createBookingRepository(db);
  const vendorRepo = createVendorRepository(db);
  const quote = await bookingRepo.findQuoteById(asQuoteId(quoteId));
  if (!quote || quote.customerId !== asUserId(customerId)) return null;
  const vendor = await vendorRepo.findVendorProfileById(quote.vendorId);
  return {
    quote,
    vendorName: vendor?.businessName ?? "Vendor",
    vendorSlug: vendor?.slug ?? "",
  };
}
