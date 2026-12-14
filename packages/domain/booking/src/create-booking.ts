import "server-only";
import {
  addMoney,
  money,
  AppError,
  asUserId,
  asVendorId,
  type Money,
  type UserId,
  type VendorId,
  type ServiceId,
  type QuoteId,
  type PolicyVersionId,
  type BookingId,
} from "@servyn/core";
import { sql, type DbExecutor } from "@servyn/db";
import { computeFreeSlots } from "./availability";
import { createBookingRepository, type Booking } from "./repository";
import type { EventDetails } from "./schema";

// ── Inputs (structural — the web layer supplies these from catalog/payments) ──

export interface BookableService {
  readonly id: ServiceId;
  readonly vendorId: VendorId;
  readonly title: string;
  readonly durationMinutes: number;
  readonly priceMinor: number;
  readonly addOns: ReadonlyArray<{ id: string; name: string; priceMinor: number }>;
  readonly bookingModel: "request" | "instant" | "quote";
  readonly leadTimeMinutes: number;
  readonly bufferMinutes: number;
}

export interface SelectedAddOn {
  readonly id: string;
  readonly name: string;
  readonly priceMinor: number;
  readonly quantity: number;
}

export interface FeeAllocation {
  readonly gross: Money;
  readonly platformFee: Money;
  readonly vendorShare: Money;
}

export interface CreateBookingInput {
  readonly customerId: UserId;
  readonly service: BookableService;
  readonly scheduledAt: Date;
  readonly selectedAddOns: ReadonlyArray<SelectedAddOn>;
  readonly eventDetails: EventDetails | null;
  readonly fee: FeeAllocation;
  readonly policyVersionId: PolicyVersionId;
  readonly quoteId?: QuoteId;
  readonly nowUtc: Date;
  // U21: opaque JSON for enhanced-tier (childcare) bookings
  readonly childcareDetails?: unknown;
}

/** Gross price = service price + Σ add-on line (price × quantity), integer pence. */
export function computeGrossPrice(
  service: BookableService,
  selectedAddOns: ReadonlyArray<SelectedAddOn>,
): Money {
  let total = money(service.priceMinor);
  for (const line of selectedAddOns) {
    total = addMoney(total, money(line.priceMinor * line.quantity));
  }
  return total;
}

/**
 * Server-side slot validation: recompute free slots for the requested date
 * and require the exact requested start time to be among them. The client's
 * slot choice is never trusted (architecture §10.2).
 */
export async function isSlotAvailable(
  executor: DbExecutor,
  service: BookableService,
  scheduledAt: Date,
  nowUtc: Date,
  excludeBookingId?: BookingId,
): Promise<boolean> {
  const isoDate = scheduledAt.toISOString().slice(0, 10);
  const repo = createBookingRepository(executor);
  const vendorId = asVendorId(service.vendorId);

  const dayStart = new Date(`${isoDate}T00:00:00.000Z`);
  const dayEnd = new Date(`${isoDate}T23:59:59.999Z`);

  const [rules, exceptions, activeBookings] = await Promise.all([
    repo.findAvailabilityRulesByVendorId(vendorId),
    repo.findAvailabilityExceptionsByVendorAndRange(vendorId, dayStart, dayEnd),
    repo.findActiveBookingsByVendorAndRange(vendorId, dayStart, dayEnd, excludeBookingId),
  ]);

  const days = computeFreeSlots({
    vendorId: service.vendorId,
    serviceId: service.id,
    durationMinutes: service.durationMinutes,
    leadTimeMinutes: service.leadTimeMinutes,
    bufferMinutes: service.bufferMinutes,
    rules,
    exceptions,
    existingBookings: activeBookings,
    fromDate: isoDate,
    toDate: isoDate,
    nowUtc,
  });

  const day = days[0];
  if (!day) return false;
  return day.slots.includes(scheduledAt.toISOString());
}

/**
 * Create a booking in its entry status (requested for the request model,
 * accepted — awaiting payment — for instant and quote conversions), append the
 * initial booking_event, all on one executor. The caller wraps the executor
 * in withTransaction and supplies the fee allocation + pinned policy version.
 */
export async function createBookingWithEvent(
  executor: DbExecutor,
  input: CreateBookingInput,
): Promise<Booking> {
  const isQuoteModel = input.service.bookingModel === "quote";
  if (!isQuoteModel) {
    // Serialize concurrent booking attempts for the same vendor + UTC date inside
    // the caller's transaction so two requests cannot both pass isSlotAvailable().
    const dateKey = `${input.service.vendorId}:${input.scheduledAt.toISOString().slice(0, 10)}`;
    await executor.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${dateKey}))`);

    const available = await isSlotAvailable(
      executor,
      input.service,
      input.scheduledAt,
      input.nowUtc,
    );
    if (!available) {
      throw new AppError(
        "CONFLICT",
        "That slot has just been taken. Please pick another time.",
        409,
        { code: "slot_taken" },
      );
    }
  }

  const repo = createBookingRepository(executor);
  const entryStatus = input.service.bookingModel === "request" ? "requested" : "accepted";

  const booking = await repo.insertBooking({
    customerId: asUserId(input.customerId),
    vendorId: asVendorId(input.service.vendorId),
    serviceId: input.service.id,
    quoteId: input.quoteId ?? null,
    bookingModel: input.service.bookingModel,
    status: entryStatus,
    scheduledAt: input.scheduledAt,
    durationMinutes: input.service.durationMinutes,
    grossPrice: input.fee.gross,
    vendorShare: input.fee.vendorShare,
    platformFee: input.fee.platformFee,
    paymentId: null,
    policyVersionId: input.policyVersionId,
    ...(input.eventDetails ? { eventDetails: input.eventDetails } : {}),
    ...(input.childcareDetails ? { childcareDetails: input.childcareDetails } : {}),
  });

  await repo.insertBookingEvent({
    bookingId: booking.id,
    status: entryStatus,
    actorId: input.customerId,
    at: Date.now(),
    metadata: {
      reason:
        entryStatus === "requested"
          ? "Booking request sent to vendor"
          : "Booking created, awaiting payment",
    },
  });

  return booking;
}
