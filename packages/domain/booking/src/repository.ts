import "server-only";
import { and, asc, desc, eq, gte, inArray, lt, lte, sql } from "drizzle-orm";
import type { DbExecutor } from "@servyn/db";
import {
  bookings,
  bookingEvents,
  quotes,
  policyVersions,
  availabilityRules,
  availabilityExceptions,
  favourites,
  services,
  payments,
  customerProfiles,
  conversations,
  disputes,
  type BookingRow,
  type NewBookingRow,
  type BookingEventRow,
  type NewBookingEventRow,
  type QuoteRow,
  type NewQuoteRow,
  type PolicyVersionRow,
  type NewPolicyVersionRow,
  type FavouriteRow,
  type NewFavouriteRow,
  type AvailabilityRuleRow,
  type AvailabilityExceptionRow,
} from "@servyn/db";
import {
  asBookingId,
  asBookingEventId,
  asQuoteId,
  asPolicyVersionId,
  asFavouriteId,
  asServiceId,
  asPaymentId,
  asUserId,
  asVendorId,
  asAvailabilityRuleId,
  asAvailabilityExceptionId,
  newUlid,
  money,
  type BookingId,
  type BookingEventId,
  type QuoteId,
  type PolicyVersionId,
  type FavouriteId,
  type ServiceId,
  type PaymentId,
  type UserId,
  type VendorId,
  type Money,
  type AvailabilityRuleId,
  type AvailabilityExceptionId,
} from "@servyn/core";
import {
  EventDetailsSchema,
  QuoteRequestSchema,
  QuoteLinesSchema,
  CancellationRuleSchema,
  RefundRuleSchema,
  BookingEventMetadataSchema,
  type EventDetails,
  type QuoteRequest,
  type QuoteLines,
  type CancellationRule,
  type RefundRule,
  type BookingEventMetadata,
  type BookingStatus,
  type RefundReasonCode,
} from "./schema";
import { transition, type BookingFsmEvent } from "./booking-fsm";

// ── Domain types ──────────────────────────────────────────────────────────────

export interface Booking {
  id: BookingId;
  customerId: UserId;
  vendorId: VendorId;
  serviceId: ServiceId;
  quoteId: QuoteId | null;
  bookingModel: "request" | "instant" | "quote";
  status: BookingStatus;
  scheduledAt: Date;
  durationMinutes: number;
  grossPrice: Money;
  vendorShare: Money;
  platformFee: Money;
  paymentId: PaymentId | null;
  policyVersionId: PolicyVersionId;
  eventDetails: EventDetails | null;
  // U21: populated only for enhanced-tier (childcare) bookings; opaque at domain layer
  childcareDetails: unknown;
  createdAt: Date;
  updatedAt: Date;
}

export interface BookingEvent {
  id: BookingEventId;
  bookingId: BookingId;
  status: BookingStatus;
  actorId: UserId;
  at: number; // epoch-ms
  metadata: BookingEventMetadata | null;
}

export interface Quote {
  id: QuoteId;
  customerId: UserId;
  vendorId: VendorId;
  state: "requested" | "quoted" | "accepted" | "declined";
  request: QuoteRequest;
  quoteLines: QuoteLines | null;
  total: Money | null;
  bookingId: BookingId | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface PolicyVersion {
  id: PolicyVersionId;
  version: string;
  cancellationRules: CancellationRule;
  refundRules: RefundRule;
  effectiveFrom: Date;
  // U31: when true, users must re-accept before continuing
  requireReacceptance: boolean;
  createdAt: Date;
}

export interface Favourite {
  id: FavouriteId;
  customerId: UserId;
  vendorId: VendorId;
  createdAt: Date;
}

// ── Availability domain types (U12) ──────────────────────────────────────────

export interface AvailabilityRule {
  id: AvailabilityRuleId;
  vendorId: VendorId;
  /** 0 = Sunday … 6 = Saturday */
  weekday: number;
  /** "HH:MM" */
  start: string;
  /** "HH:MM" */
  end: string;
  effectiveFrom: Date | null;
  effectiveTo: Date | null;
  createdAt: Date;
}

export interface AvailabilityException {
  id: AvailabilityExceptionId;
  vendorId: VendorId;
  date: Date;
  kind: "unavailable" | "available_override";
  /** "HH:MM" or null */
  start: string | null;
  /** "HH:MM" or null */
  end: string | null;
  createdAt: Date;
}

export interface ConflictResult {
  count: number;
  earliestDate: string | null;
}

export interface WeekdayRuleInput {
  weekday: number;
  start: string;
  end: string;
}

// ── Mappers ───────────────────────────────────────────────────────────────────

export function mapBooking(row: BookingRow): Booking {
  return {
    id: asBookingId(row.id),
    customerId: asUserId(row.customerId),
    vendorId: asVendorId(row.vendorId),
    serviceId: asServiceId(row.serviceId),
    quoteId: row.quoteId !== null && row.quoteId !== undefined ? asQuoteId(row.quoteId) : null,
    bookingModel: row.bookingModel,
    status: row.status,
    scheduledAt: row.scheduledAt,
    durationMinutes: row.durationMinutes,
    grossPrice: money(row.grossPriceMinor),
    vendorShare: money(row.vendorShareMinor),
    platformFee: money(row.platformFeeMinor),
    paymentId:
      row.paymentId !== null && row.paymentId !== undefined ? asPaymentId(row.paymentId) : null,
    policyVersionId: asPolicyVersionId(row.policyVersionId),
    eventDetails:
      row.eventDetails !== null && row.eventDetails !== undefined
        ? EventDetailsSchema.parse(row.eventDetails)
        : null,
    childcareDetails: row.childcareDetails ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function mapBookingEvent(row: BookingEventRow): BookingEvent {
  return {
    id: asBookingEventId(row.id),
    bookingId: asBookingId(row.bookingId),
    status: row.status,
    actorId: asUserId(row.actorId),
    at: row.at,
    metadata:
      row.metadata !== null && row.metadata !== undefined
        ? BookingEventMetadataSchema.parse(row.metadata)
        : null,
  };
}

export function mapQuote(row: QuoteRow): Quote {
  return {
    id: asQuoteId(row.id),
    customerId: asUserId(row.customerId),
    vendorId: asVendorId(row.vendorId),
    state: row.state,
    request: QuoteRequestSchema.parse(row.request),
    quoteLines:
      row.quoteLines !== null && row.quoteLines !== undefined
        ? QuoteLinesSchema.parse(row.quoteLines)
        : null,
    total: row.totalMinor !== null && row.totalMinor !== undefined ? money(row.totalMinor) : null,
    bookingId:
      row.bookingId !== null && row.bookingId !== undefined ? asBookingId(row.bookingId) : null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function mapPolicyVersion(row: PolicyVersionRow): PolicyVersion {
  return {
    id: asPolicyVersionId(row.id),
    version: row.version,
    cancellationRules: CancellationRuleSchema.parse(row.cancellationRules),
    refundRules: RefundRuleSchema.parse(row.refundRules),
    effectiveFrom: row.effectiveFrom,
    requireReacceptance: row.requireReacceptance ?? false,
    createdAt: row.createdAt,
  };
}

export function mapFavourite(row: FavouriteRow): Favourite {
  return {
    id: asFavouriteId(row.id),
    customerId: asUserId(row.customerId),
    vendorId: asVendorId(row.vendorId),
    createdAt: row.createdAt,
  };
}

// ── Availability mappers (U12) ────────────────────────────────────────────────

export function mapAvailabilityRule(row: AvailabilityRuleRow): AvailabilityRule {
  // Normalize "HH:MM:SS" → "HH:MM"
  const normalizeTime = (t: string) => t.slice(0, 5);
  return {
    id: asAvailabilityRuleId(row.id),
    vendorId: asVendorId(row.vendorId),
    weekday: row.weekday,
    start: normalizeTime(row.start),
    end: normalizeTime(row.end),
    effectiveFrom: row.effectiveFrom ?? null,
    effectiveTo: row.effectiveTo ?? null,
    createdAt: row.createdAt,
  };
}

export function mapAvailabilityException(row: AvailabilityExceptionRow): AvailabilityException {
  const normalizeTime = (t: string | null | undefined) =>
    t != null ? t.slice(0, 5) : null;
  return {
    id: asAvailabilityExceptionId(row.id),
    vendorId: asVendorId(row.vendorId),
    date: row.date,
    kind: row.kind,
    start: normalizeTime(row.start),
    end: normalizeTime(row.end),
    createdAt: row.createdAt,
  };
}

// ── Repository factory ────────────────────────────────────────────────────────

export function createBookingRepository(executor: DbExecutor) {
  return {
    // ── Bookings ────────────────────────────────────────────────────────────

    async insertBooking(
      data: Omit<
        NewBookingRow,
        "id" | "grossPriceMinor" | "vendorShareMinor" | "platformFeeMinor" | "eventDetails" | "childcareDetails"
      > & {
        grossPrice: Money;
        vendorShare: Money;
        platformFee: Money;
        eventDetails?: EventDetails;
        childcareDetails?: unknown;
      },
    ): Promise<Booking> {
      const id = newUlid();
      const [row] = await executor
        .insert(bookings)
        .values({
          ...data,
          id,
          grossPriceMinor: data.grossPrice.amountMinor,
          vendorShareMinor: data.vendorShare.amountMinor,
          platformFeeMinor: data.platformFee.amountMinor,
          eventDetails: data.eventDetails ?? null,
          childcareDetails: data.childcareDetails ?? null,
        })
        .returning();
      if (!row) throw new Error("Insert booking returned no row");
      return mapBooking(row);
    },

    async findBookingById(id: BookingId): Promise<Booking | null> {
      const [row] = await executor.select().from(bookings).where(eq(bookings.id, id)).limit(1);
      return row ? mapBooking(row) : null;
    },

    async findBookingsByCustomerId(customerId: UserId): Promise<Booking[]> {
      const rows = await executor
        .select()
        .from(bookings)
        .where(eq(bookings.customerId, customerId));
      return rows.map(mapBooking);
    },

    async findBookingsByVendorId(vendorId: VendorId): Promise<Booking[]> {
      const rows = await executor.select().from(bookings).where(eq(bookings.vendorId, vendorId));
      return rows.map(mapBooking);
    },

    // ── BookingEvents (append-only) ─────────────────────────────────────────

    async insertBookingEvent(
      data: Omit<NewBookingEventRow, "id" | "metadata"> & {
        metadata?: BookingEventMetadata;
      },
    ): Promise<BookingEvent> {
      const id = newUlid();
      const [row] = await executor
        .insert(bookingEvents)
        .values({
          ...data,
          id,
          metadata: data.metadata ?? null,
        })
        .returning();
      if (!row) throw new Error("Insert booking event returned no row");
      return mapBookingEvent(row);
    },

    async findBookingEventsByBookingId(bookingId: BookingId): Promise<BookingEvent[]> {
      const rows = await executor
        .select()
        .from(bookingEvents)
        .where(eq(bookingEvents.bookingId, bookingId));
      return rows.map(mapBookingEvent);
    },

    // ── Quotes ──────────────────────────────────────────────────────────────

    async insertQuote(
      data: Omit<NewQuoteRow, "id" | "request" | "quoteLines"> & {
        request: QuoteRequest;
        quoteLines?: QuoteLines;
      },
    ): Promise<Quote> {
      const id = newUlid();
      const [row] = await executor
        .insert(quotes)
        .values({
          ...data,
          id,
          request: data.request,
          quoteLines: data.quoteLines ?? null,
        })
        .returning();
      if (!row) throw new Error("Insert quote returned no row");
      return mapQuote(row);
    },

    async findQuoteById(id: QuoteId): Promise<Quote | null> {
      const [row] = await executor.select().from(quotes).where(eq(quotes.id, id)).limit(1);
      return row ? mapQuote(row) : null;
    },

    // ── PolicyVersions (append-only) ────────────────────────────────────────

    async insertPolicyVersion(
      data: Omit<NewPolicyVersionRow, "id" | "cancellationRules" | "refundRules"> & {
        cancellationRules: CancellationRule;
        refundRules: RefundRule;
      },
    ): Promise<PolicyVersion> {
      const id = newUlid();
      const [row] = await executor
        .insert(policyVersions)
        .values({
          ...data,
          id,
          cancellationRules: data.cancellationRules,
          refundRules: data.refundRules,
        })
        .returning();
      if (!row) throw new Error("Insert policy version returned no row");
      return mapPolicyVersion(row);
    },

    async findLatestPolicyVersion(asOf: Date = new Date()): Promise<PolicyVersion | null> {
      const rows = await executor
        .select()
        .from(policyVersions)
        .where(lte(policyVersions.effectiveFrom, asOf))
        .orderBy(desc(policyVersions.effectiveFrom), desc(policyVersions.createdAt))
        .limit(1);
      return rows[0] ? mapPolicyVersion(rows[0]) : null;
    },

    async findLatestReacceptancePolicyVersion(): Promise<PolicyVersion | null> {
      const rows = await executor
        .select()
        .from(policyVersions)
        .where(eq(policyVersions.requireReacceptance, true))
        .orderBy(desc(policyVersions.effectiveFrom), desc(policyVersions.createdAt))
        .limit(1);
      return rows[0] ? mapPolicyVersion(rows[0]) : null;
    },

    async findPolicyVersionById(id: PolicyVersionId): Promise<PolicyVersion | null> {
      const [row] = await executor
        .select()
        .from(policyVersions)
        .where(eq(policyVersions.id, id))
        .limit(1);
      return row ? mapPolicyVersion(row) : null;
    },

    // ── Favourites ──────────────────────────────────────────────────────────

    async insertFavourite(data: Omit<NewFavouriteRow, "id">): Promise<Favourite> {
      const id = newUlid();
      const [row] = await executor
        .insert(favourites)
        .values({ ...data, id })
        .returning();
      if (!row) throw new Error("Insert favourite returned no row");
      return mapFavourite(row);
    },

    async findFavouritesByCustomerId(customerId: UserId): Promise<Favourite[]> {
      const rows = await executor
        .select()
        .from(favourites)
        .where(eq(favourites.customerId, customerId));
      return rows.map(mapFavourite);
    },

    async deleteFavourite(id: FavouriteId): Promise<void> {
      await executor.delete(favourites).where(eq(favourites.id, id));
    },

    // ── Availability queries & CRUD (U11 / U12) ─────────────────────────────

    async findAvailabilityRulesByVendorId(vendorId: VendorId): Promise<AvailabilityRule[]> {
      const rows = await executor
        .select()
        .from(availabilityRules)
        .where(eq(availabilityRules.vendorId, vendorId))
        .orderBy(asc(availabilityRules.weekday), asc(availabilityRules.start));
      return rows.map(mapAvailabilityRule);
    },

    async findAvailabilityExceptionsByVendorAndRange(
      vendorId: VendorId,
      fromDate: Date,
      toDate: Date,
    ): Promise<AvailabilityException[]> {
      const rows = await executor
        .select()
        .from(availabilityExceptions)
        .where(
          and(
            eq(availabilityExceptions.vendorId, vendorId),
            gte(availabilityExceptions.date, fromDate),
            lte(availabilityExceptions.date, toDate),
          ),
        )
        .orderBy(asc(availabilityExceptions.date));
      return rows.map(mapAvailabilityException);
    },

    async findActiveBookingsByVendorAndRange(
      vendorId: VendorId,
      fromDate: Date,
      toDate: Date,
      excludeBookingId?: BookingId,
    ): Promise<
      Array<{ id: BookingId; scheduledAt: Date; durationMinutes: number; status: BookingStatus }>
    > {
      const occupyingStatuses: BookingStatus[] = [
        "requested",
        "accepted",
        "confirmed",
        "in_progress",
        "vendor_complete",
      ];
      const rows = await executor
        .select({
          id: bookings.id,
          scheduledAt: bookings.scheduledAt,
          durationMinutes: bookings.durationMinutes,
          status: bookings.status,
        })
        .from(bookings)
        .where(
          and(
            eq(bookings.vendorId, vendorId),
            gte(bookings.scheduledAt, fromDate),
            lte(bookings.scheduledAt, toDate),
            inArray(bookings.status, occupyingStatuses),
            ...(excludeBookingId !== undefined
              ? [sql`${bookings.id} <> ${excludeBookingId}`]
              : []),
          ),
        );
      return rows.map((r) => ({
        id: asBookingId(r.id),
        scheduledAt: r.scheduledAt,
        durationMinutes: r.durationMinutes,
        status: r.status,
      }));
    },

    /** Insert a single availability rule. */
    async insertAvailabilityRule(data: {
      vendorId: VendorId;
      weekday: number;
      start: string;
      end: string;
      effectiveFrom?: Date | null;
      effectiveTo?: Date | null;
    }): Promise<AvailabilityRule> {
      const id = newUlid();
      const [row] = await executor
        .insert(availabilityRules)
        .values({
          id,
          vendorId: data.vendorId,
          weekday: data.weekday,
          start: data.start,
          end: data.end,
          effectiveFrom: data.effectiveFrom ?? null,
          effectiveTo: data.effectiveTo ?? null,
        })
        .returning();
      if (!row) throw new Error("Insert availability rule returned no row");
      return mapAvailabilityRule(row);
    },

    /**
     * Delete all existing rules for a weekday then optionally insert a new one.
     * Pass `window: null` to delete without replacing (toggles day off).
     */
    async upsertWeekdayRule(
      vendorId: VendorId,
      weekday: number,
      window: { start: string; end: string } | null,
      effective: { effectiveFrom?: Date | null; effectiveTo?: Date | null } = {},
    ): Promise<void> {
      await executor
        .delete(availabilityRules)
        .where(
          and(
            eq(availabilityRules.vendorId, vendorId),
            eq(availabilityRules.weekday, weekday),
          ),
        );
      if (window !== null) {
        await executor.insert(availabilityRules).values({
          id: newUlid(),
          vendorId,
          weekday,
          start: window.start,
          end: window.end,
          effectiveFrom: effective.effectiveFrom ?? null,
          effectiveTo: effective.effectiveTo ?? null,
        });
      }
    },

    /** Delete a single rule by ID. */
    async deleteAvailabilityRule(id: AvailabilityRuleId): Promise<void> {
      await executor.delete(availabilityRules).where(eq(availabilityRules.id, id));
    },

    /** Delete all rules for a given weekday. */
    async deleteAvailabilityRulesByVendorAndWeekday(
      vendorId: VendorId,
      weekday: number,
    ): Promise<void> {
      await executor
        .delete(availabilityRules)
        .where(
          and(
            eq(availabilityRules.vendorId, vendorId),
            eq(availabilityRules.weekday, weekday),
          ),
        );
    },

    /**
     * Delete all existing weekday rules for the vendor then insert new ones.
     * Used by the RecurringRulesDialog "Replace all" action.
     */
    async replaceAllWeekdayRules(vendorId: VendorId, rules: WeekdayRuleInput[]): Promise<void> {
      await executor.delete(availabilityRules).where(eq(availabilityRules.vendorId, vendorId));
      if (rules.length > 0) {
        await executor.insert(availabilityRules).values(
          rules.map((r) => ({
            id: newUlid(),
            vendorId,
            weekday: r.weekday,
            start: r.start,
            end: r.end,
            effectiveFrom: null as Date | null,
            effectiveTo: null as Date | null,
          })),
        );
      }
    },

    /** Insert availability exceptions (unavailable / available_override). */
    async insertAvailabilityExceptions(
      data: Array<{
        vendorId: VendorId;
        date: Date;
        kind: "unavailable" | "available_override";
        start?: string | null;
        end?: string | null;
      }>,
    ): Promise<AvailabilityException[]> {
      if (data.length === 0) return [];
      const rows = await executor
        .insert(availabilityExceptions)
        .values(
          data.map((d) => ({
            id: newUlid(),
            vendorId: d.vendorId,
            date: d.date,
            kind: d.kind,
            start: d.start ?? null,
            end: d.end ?? null,
          })),
        )
        .returning();
      return rows.map(mapAvailabilityException);
    },

    /**
     * Delete a single exception by ID, scoped to the owning vendor.
     * Returns the ISO date of the deleted exception, or null when nothing matched
     * (unknown ID or owned by another vendor).
     */
    async deleteAvailabilityException(
      id: AvailabilityExceptionId,
      vendorId: VendorId,
    ): Promise<string | null> {
      const rows = await executor
        .delete(availabilityExceptions)
        .where(
          and(eq(availabilityExceptions.id, id), eq(availabilityExceptions.vendorId, vendorId)),
        )
        .returning({ date: availabilityExceptions.date });
      const row = rows[0];
      return row ? row.date.toISOString().slice(0, 10) : null;
    },

    /**
     * Delete all exceptions for a vendor on specific dates
     * (prevents duplicate exceptions on the same date).
     */
    async deleteAvailabilityExceptionsByVendorAndDates(
      vendorId: VendorId,
      dates: Date[],
    ): Promise<void> {
      if (dates.length === 0) return;
      for (const date of dates) {
        const dateStr = date.toISOString().slice(0, 10);
        await executor
          .delete(availabilityExceptions)
          .where(
            and(
              eq(availabilityExceptions.vendorId, vendorId),
              sql`DATE(${availabilityExceptions.date}) = ${dateStr}`,
            ),
          );
      }
    },

    /**
     * Returns how many active bookings fall on any of the given ISO-date strings,
     * and the ISO string of the earliest affected date.
     */
    async findConflictingBookings(
      vendorId: VendorId,
      affectedDates: string[],
    ): Promise<ConflictResult> {
      if (affectedDates.length === 0) return { count: 0, earliestDate: null };

      const occupyingStatuses: BookingStatus[] = [
        "requested",
        "accepted",
        "confirmed",
        "in_progress",
        "vendor_complete",
      ];

      const sorted = [...affectedDates].sort();
      const fromDate = new Date(`${sorted[0]}T00:00:00.000Z`);
      const toDate = new Date(`${sorted[sorted.length - 1]}T23:59:59.999Z`);

      const rows = await executor
        .select({ scheduledAt: bookings.scheduledAt })
        .from(bookings)
        .where(
          and(
            eq(bookings.vendorId, vendorId),
            gte(bookings.scheduledAt, fromDate),
            lte(bookings.scheduledAt, toDate),
            inArray(bookings.status, occupyingStatuses),
          ),
        )
        .orderBy(asc(bookings.scheduledAt));

      const dateSet = new Set(affectedDates);
      const matching = rows.filter((r) =>
        dateSet.has(r.scheduledAt.toISOString().slice(0, 10)),
      );

      if (matching.length === 0) return { count: 0, earliestDate: null };
      return {
        count: matching.length,
        earliestDate: matching[0]!.scheduledAt.toISOString().slice(0, 10),
      };
    },

    // ── Booking FSM (U13) ───────────────────────────────────────────────────

    /**
     * Lock the booking row, load its pinned policy, run booking-fsm.transition(),
     * update bookings.status (+ scheduled_at for reschedule_confirmed), and append
     * the booking_event — all on this repository's executor. The caller wraps the
     * executor in withTransaction and supplies `onRefund` (a closure over the
     * payments repository on the same transaction) so a cancellation's Refund row
     * is written in the same transaction.
     */
    async applyTransition(data: {
      bookingId: BookingId;
      event: BookingFsmEvent;
      actorId: UserId;
      metadata?: BookingEventMetadata;
      onRefund?: (refund: { amount: Money; reason: RefundReasonCode }) => Promise<void>;
    }): Promise<{ booking: Booking; refund: Money | null }> {
      const [row] = await executor
        .select()
        .from(bookings)
        .where(eq(bookings.id, data.bookingId))
        .limit(1)
        .for("update");
      if (!row) throw new Error(`Booking ${data.bookingId} not found`);
      const booking = mapBooking(row);

      const policyRow = await executor
        .select()
        .from(policyVersions)
        .where(eq(policyVersions.id, booking.policyVersionId))
        .limit(1);
      if (!policyRow[0]) throw new Error(`Policy version ${booking.policyVersionId} not found`);
      const policy = mapPolicyVersion(policyRow[0]);

      const result = transition(booking, data.event, policy);
      if (!result.ok) throw result.error;
      const { status, scheduledAt, refund } = result.value;

      const [updated] = await executor
        .update(bookings)
        .set({
          status,
          ...(scheduledAt !== undefined ? { scheduledAt } : {}),
          updatedAt: new Date(),
        })
        .where(eq(bookings.id, booking.id))
        .returning();
      if (!updated) throw new Error(`Booking ${booking.id} update returned no row`);

      await executor.insert(bookingEvents).values({
        id: newUlid(),
        bookingId: booking.id,
        status,
        actorId: data.actorId,
        at: Date.now(),
        metadata: data.metadata ?? null,
      });

      let refundAmount: Money | null = null;
      if (refund !== undefined && refund.amountMinor > 0) {
        refundAmount = refund;
        if (data.onRefund) {
          const reason: RefundReasonCode =
            data.event.type === "vendor_cancel"
              ? "vendor_cancel"
              : data.event.type === "no_show"
                ? "admin"
                : "customer_cancel";
          await data.onRefund({ amount: refund, reason });
        }
      }

      return { booking: mapBooking(updated), refund: refundAmount };
    },

    /** Set the linked payment + metadata on a booking (used by the pay step). */
    async attachPaymentToBooking(
      bookingId: BookingId,
      paymentId: PaymentId,
    ): Promise<Booking> {
      const [updated] = await executor
        .update(bookings)
        .set({ paymentId, updatedAt: new Date() })
        .where(eq(bookings.id, bookingId))
        .returning();
      if (!updated) throw new Error(`Booking ${bookingId} payment attach returned no row`);
      return mapBooking(updated);
    },

    async findBookingsByVendorIdAndStatuses(
      vendorId: VendorId,
      statuses: BookingStatus[],
    ): Promise<Booking[]> {
      if (statuses.length === 0) return [];
      const rows = await executor
        .select()
        .from(bookings)
        .where(and(eq(bookings.vendorId, vendorId), inArray(bookings.status, statuses)))
        .orderBy(asc(bookings.scheduledAt));
      return rows.map(mapBooking);
    },

    async findBookingsByCustomerIdAndStatuses(
      customerId: UserId,
      statuses: BookingStatus[],
    ): Promise<Booking[]> {
      if (statuses.length === 0) return [];
      const rows = await executor
        .select()
        .from(bookings)
        .where(and(eq(bookings.customerId, customerId), inArray(bookings.status, statuses)))
        .orderBy(asc(bookings.scheduledAt));
      return rows.map(mapBooking);
    },

    // ── Quotes (U13) ─────────────────────────────────────────────────────────

    async updateQuote(
      id: QuoteId,
      patch: {
        state?: "requested" | "quoted" | "accepted" | "declined";
        quoteLines?: QuoteLines;
        totalMinor?: number;
        bookingId?: BookingId;
      },
    ): Promise<Quote | null> {
      const [row] = await executor
        .update(quotes)
        .set({
          ...(patch.state !== undefined ? { state: patch.state } : {}),
          ...(patch.quoteLines !== undefined ? { quoteLines: patch.quoteLines } : {}),
          ...(patch.totalMinor !== undefined ? { totalMinor: patch.totalMinor } : {}),
          ...(patch.bookingId !== undefined ? { bookingId: patch.bookingId } : {}),
          updatedAt: new Date(),
        })
        .where(eq(quotes.id, id))
        .returning();
      return row ? mapQuote(row) : null;
    },

    async findQuotesByVendorId(vendorId: VendorId): Promise<Quote[]> {
      const rows = await executor
        .select()
        .from(quotes)
        .where(eq(quotes.vendorId, vendorId))
        .orderBy(desc(quotes.updatedAt));
      return rows.map(mapQuote);
    },

    async findQuotesByCustomerId(customerId: UserId): Promise<Quote[]> {
      const rows = await executor
        .select()
        .from(quotes)
        .where(eq(quotes.customerId, customerId))
        .orderBy(desc(quotes.updatedAt));
      return rows.map(mapQuote);
    },

    // ── Vendor bookings list (U22) ───────────────────────────────────────────

    async listBookingsForVendor(
      vendorId: VendorId,
      opts: {
        status?: string;
        from?: Date;
        to?: Date;
        limit?: number;
        cursor?: string;
      },
    ): Promise<{
      items: Array<{
        id: string;
        status: string;
        serviceTitle: string;
        customerDisplayName: string;
        scheduledAt: Date;
        durationMinutes: number;
        grossMinor: number;
        platformFeeMinor: number;
        vendorShareMinor: number;
        paymentState: string | null;
        autoReleaseAt: Date | null;
        notes: string | null;
        conversationId: string | null;
        hasChildcareDetails: boolean;
        disputeId: string | null;
      }>;
      nextCursor: string | null;
    }> {
      const pageSize = Math.min(Math.max(opts.limit ?? 50, 1), 100);

      const conditions: ReturnType<typeof eq>[] = [eq(bookings.vendorId, vendorId)];
      if (opts.status && opts.status !== "all") {
        if (opts.status === "upcoming") {
          conditions.push(inArray(bookings.status, ["accepted", "confirmed"]));
        } else {
          // Cast through sql to bypass strict union type check
          conditions.push(eq(bookings.status, sql`${opts.status}::text` as unknown as typeof bookings.status));
        }
      }
      if (opts.from) {
        conditions.push(gte(bookings.scheduledAt, opts.from));
      }
      if (opts.to) {
        conditions.push(lte(bookings.scheduledAt, opts.to));
      }
      if (opts.cursor) {
        conditions.push(lt(bookings.id, opts.cursor));
      }

      const rows = await executor
        .select({
          id: bookings.id,
          status: bookings.status,
          scheduledAt: bookings.scheduledAt,
          durationMinutes: bookings.durationMinutes,
          grossMinor: bookings.grossPriceMinor,
          platformFeeMinor: bookings.platformFeeMinor,
          vendorShareMinor: bookings.vendorShareMinor,
          notes: sql<string | null>`${bookings.eventDetails}->>'notes'`,
          childcareDetails: bookings.childcareDetails,
          serviceTitle: services.title,
          customerDisplayName: customerProfiles.displayName,
          paymentState: payments.state,
          autoReleaseAt: payments.autoReleaseAt,
          conversationId: conversations.id,
          disputeId: disputes.id,
        })
        .from(bookings)
        .leftJoin(services, eq(bookings.serviceId, services.id))
        .leftJoin(customerProfiles, eq(bookings.customerId, customerProfiles.userId))
        .leftJoin(payments, eq(bookings.paymentId, payments.id))
        .leftJoin(conversations, eq(conversations.bookingId, bookings.id))
        .leftJoin(disputes, eq(disputes.bookingId, bookings.id))
        .where(and(...conditions))
        .orderBy(desc(bookings.id))
        .limit(pageSize + 1);

      const hasMore = rows.length > pageSize;
      const pageRows = hasMore ? rows.slice(0, pageSize) : rows;

      const items = pageRows.map((r) => {
        const rawName = r.customerDisplayName ?? "Customer";
        const parts = rawName.trim().split(/\s+/);
        const firstName = parts[0] ?? "Customer";
        const lastInitial = parts.length > 1 ? ` ${parts[parts.length - 1]!.charAt(0)}.` : "";

        return {
          id: r.id,
          status: r.status,
          serviceTitle: r.serviceTitle ?? "Service",
          customerDisplayName: `${firstName}${lastInitial}`,
          scheduledAt: r.scheduledAt,
          durationMinutes: r.durationMinutes,
          grossMinor: r.grossMinor,
          platformFeeMinor: r.platformFeeMinor,
          vendorShareMinor: r.vendorShareMinor,
          paymentState: r.paymentState ?? null,
          autoReleaseAt: r.autoReleaseAt ?? null,
          notes: r.notes ?? null,
          conversationId: r.conversationId ?? null,
          hasChildcareDetails: r.childcareDetails != null,
          disputeId: r.disputeId ?? null,
        };
      });

      const nextCursor =
        hasMore && pageRows.length > 0 ? (pageRows[pageRows.length - 1]?.id ?? null) : null;

      return { items, nextCursor };
    },

    async getBookingForVendor(
      vendorId: VendorId,
      bookingId: BookingId,
    ): Promise<{
      id: string;
      customerId: string;
      status: string;
      serviceTitle: string;
      customerDisplayName: string;
      scheduledAt: Date;
      durationMinutes: number;
      grossMinor: number;
      platformFeeMinor: number;
      vendorShareMinor: number;
      paymentState: string | null;
      autoReleaseAt: Date | null;
      notes: string | null;
      conversationId: string | null;
      hasChildcareDetails: boolean;
      disputeId: string | null;
    } | null> {
      const [r] = await executor
        .select({
          id: bookings.id,
          customerId: bookings.customerId,
          status: bookings.status,
          scheduledAt: bookings.scheduledAt,
          durationMinutes: bookings.durationMinutes,
          grossMinor: bookings.grossPriceMinor,
          platformFeeMinor: bookings.platformFeeMinor,
          vendorShareMinor: bookings.vendorShareMinor,
          notes: sql<string | null>`${bookings.eventDetails}->>'notes'`,
          childcareDetails: bookings.childcareDetails,
          serviceTitle: services.title,
          customerDisplayName: customerProfiles.displayName,
          paymentState: payments.state,
          autoReleaseAt: payments.autoReleaseAt,
          conversationId: conversations.id,
          disputeId: disputes.id,
        })
        .from(bookings)
        .leftJoin(services, eq(bookings.serviceId, services.id))
        .leftJoin(customerProfiles, eq(bookings.customerId, customerProfiles.userId))
        .leftJoin(payments, eq(bookings.paymentId, payments.id))
        .leftJoin(conversations, eq(conversations.bookingId, bookings.id))
        .leftJoin(disputes, eq(disputes.bookingId, bookings.id))
        .where(and(eq(bookings.vendorId, vendorId), eq(bookings.id, bookingId)))
        .limit(1);

      if (!r) return null;

      const rawName = r.customerDisplayName ?? "Customer";
      const parts = rawName.trim().split(/\s+/);
      const firstName = parts[0] ?? "Customer";
      const lastInitial = parts.length > 1 ? ` ${parts[parts.length - 1]!.charAt(0)}.` : "";

      return {
        id: r.id,
        customerId: r.customerId,
        status: r.status,
        serviceTitle: r.serviceTitle ?? "Service",
        customerDisplayName: `${firstName}${lastInitial}`,
        scheduledAt: r.scheduledAt,
        durationMinutes: r.durationMinutes,
        grossMinor: r.grossMinor,
        platformFeeMinor: r.platformFeeMinor,
        vendorShareMinor: r.vendorShareMinor,
        paymentState: r.paymentState ?? null,
        autoReleaseAt: r.autoReleaseAt ?? null,
        notes: r.notes ?? null,
        conversationId: r.conversationId ?? null,
        hasChildcareDetails: r.childcareDetails != null,
        disputeId: r.disputeId ?? null,
      };
    },

    async getVendorBookingsForExport(
      vendorId: VendorId,
      rangeFrom: Date,
      rangeTo: Date,
    ): Promise<
      Array<{
        bookingId: string;
        serviceTitle: string;
        customerName: string;
        scheduledAt: Date;
        durationMinutes: number;
        grossMinor: number;
        platformFeeMinor: number;
        vendorShareMinor: number;
        status: string;
        paymentState: string | null;
      }>
    > {
      const rows = await executor
        .select({
          id: bookings.id,
          status: bookings.status,
          scheduledAt: bookings.scheduledAt,
          durationMinutes: bookings.durationMinutes,
          grossMinor: bookings.grossPriceMinor,
          platformFeeMinor: bookings.platformFeeMinor,
          vendorShareMinor: bookings.vendorShareMinor,
          serviceTitle: services.title,
          customerDisplayName: customerProfiles.displayName,
          paymentState: payments.state,
        })
        .from(bookings)
        .leftJoin(services, eq(bookings.serviceId, services.id))
        .leftJoin(customerProfiles, eq(bookings.customerId, customerProfiles.userId))
        .leftJoin(payments, eq(bookings.paymentId, payments.id))
        .where(
          and(
            eq(bookings.vendorId, vendorId),
            gte(bookings.scheduledAt, rangeFrom),
            lte(bookings.scheduledAt, rangeTo),
          ),
        )
        .orderBy(asc(bookings.scheduledAt));

      return rows.map((r) => {
        const rawName = r.customerDisplayName ?? "Customer";
        const parts = rawName.trim().split(/\s+/);
        const firstName = parts[0] ?? "Customer";
        const lastInitial = parts.length > 1 ? ` ${parts[parts.length - 1]!.charAt(0)}.` : "";
        return {
          bookingId: r.id,
          serviceTitle: r.serviceTitle ?? "Service",
          customerName: `${firstName}${lastInitial}`,
          scheduledAt: r.scheduledAt,
          durationMinutes: r.durationMinutes,
          grossMinor: r.grossMinor,
          platformFeeMinor: r.platformFeeMinor,
          vendorShareMinor: r.vendorShareMinor,
          status: r.status,
          paymentState: r.paymentState ?? null,
        };
      });
    },
  };
}
export type BookingRepository = ReturnType<typeof createBookingRepository>;

