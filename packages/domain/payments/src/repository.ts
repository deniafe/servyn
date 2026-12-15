import "server-only";
import { and, asc, desc, eq, gte, isNull, lt, lte, or, sql } from "drizzle-orm";
import {
  payments,
  transfers,
  refunds,
  feeWaivers,
  bookings,
  services,
  type DbExecutor,
  type PaymentRow,
  type NewPaymentRow,
  type TransferRow,
  type NewTransferRow,
  type RefundRow,
  type NewRefundRow,
  type FeeWaiverRow,
  type NewFeeWaiverRow,
} from "@servyn/db";
import {
  asPaymentId,
  asTransferId,
  asRefundId,
  asFeeWaiverId,
  asBookingId,
  asOrderId,
  asVendorId,
  newUlid,
  money,
  type PaymentId,
  type TransferId,
  type RefundId,
  type FeeWaiverId,
  type BookingId,
  type OrderId,
  type VendorId,
  type Money,
} from "@servyn/core";
import {
  PaymentStateSchema,
  type PaymentState,
  type ReleaseBasis,
  type RefundReason,
  type FeeWaiverKind,
} from "./schema";

// ── Domain types ──────────────────────────────────────────────────────────────

export interface Payment {
  id: PaymentId;
  bookingId: BookingId | null;
  orderId: OrderId | null;
  stripePaymentIntentId: string | null;
  amount: Money;
  vendorShare: Money;
  platformFee: Money;
  state: PaymentState;
  heldAt: Date | null;
  releasableAt: Date | null;
  releasedAt: Date | null;
  releaseBasis: ReleaseBasis | null;
  autoReleaseAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface Transfer {
  id: TransferId;
  paymentId: PaymentId;
  stripeTransferId: string;
  amount: Money;
  createdAt: Date;
}

export interface Refund {
  id: RefundId;
  paymentId: PaymentId;
  stripeRefundId: string;
  amount: Money;
  vendorShareReturned: Money;
  reason: RefundReason;
  createdAt: Date;
}

export interface FeeWaiver {
  id: FeeWaiverId;
  vendorId: VendorId | null;
  kind: FeeWaiverKind;
  startsOn: Date;
  endsOn: Date; // null DB value mapped to far-future sentinel (2099-01-01)
  feeOverrideBps: number;
  promoCode: string | null;
  createdAt: Date;
}

// ── Mappers ───────────────────────────────────────────────────────────────────

export function mapPayment(row: PaymentRow): Payment {
  return {
    id: asPaymentId(row.id),
    bookingId:
      row.bookingId !== null && row.bookingId !== undefined ? asBookingId(row.bookingId) : null,
    orderId: row.orderId !== null && row.orderId !== undefined ? asOrderId(row.orderId) : null,
    stripePaymentIntentId: row.stripePaymentIntentId ?? null,
    amount: money(row.amountMinor),
    vendorShare: money(row.vendorShareMinor),
    platformFee: money(row.platformFeeMinor),
    state: PaymentStateSchema.parse(row.state),
    heldAt: row.heldAt ?? null,
    releasableAt: row.releasableAt ?? null,
    releasedAt: row.releasedAt ?? null,
    releaseBasis: row.releaseBasis ?? null,
    autoReleaseAt: row.autoReleaseAt ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function mapTransfer(row: TransferRow): Transfer {
  return {
    id: asTransferId(row.id),
    paymentId: asPaymentId(row.paymentId),
    stripeTransferId: row.stripeTransferId,
    amount: money(row.amountMinor),
    createdAt: row.createdAt,
  };
}

export function mapRefund(row: RefundRow): Refund {
  return {
    id: asRefundId(row.id),
    paymentId: asPaymentId(row.paymentId),
    stripeRefundId: row.stripeRefundId,
    amount: money(row.amountMinor),
    vendorShareReturned: money(row.vendorShareReturnedMinor),
    reason: row.reason,
    createdAt: row.createdAt,
  };
}

export function mapFeeWaiver(row: FeeWaiverRow): FeeWaiver {
  return {
    id: asFeeWaiverId(row.id),
    vendorId: row.vendorId ? asVendorId(row.vendorId) : null,
    kind: row.kind,
    startsOn: row.startsOn,
    // null endsOn means open-ended; map to a far-future sentinel so existing
    // `fw.endsOn >= asOf` comparisons in findActiveFeeWaiverForVendor still work
    endsOn: row.endsOn ?? new Date("2099-01-01T00:00:00Z"),
    feeOverrideBps: row.feeOverrideBps,
    promoCode: row.promoCode ?? null,
    createdAt: row.createdAt,
  };
}

// ── Repository factory ────────────────────────────────────────────────────────

export function createPaymentsRepository(executor: DbExecutor) {
  return {
    // ── Payments ────────────────────────────────────────────────────────────

    async insertPayment(
      data: Omit<NewPaymentRow, "id" | "amountMinor" | "vendorShareMinor" | "platformFeeMinor"> & {
        amount: Money;
        vendorShare: Money;
        platformFee: Money;
      },
    ): Promise<Payment> {
      const id = newUlid();
      const [row] = await executor
        .insert(payments)
        .values({
          ...data,
          id,
          amountMinor: data.amount.amountMinor,
          vendorShareMinor: data.vendorShare.amountMinor,
          platformFeeMinor: data.platformFee.amountMinor,
        })
        .returning();
      if (!row) throw new Error("Insert payment returned no row");
      return mapPayment(row);
    },

    async findPaymentById(id: PaymentId): Promise<Payment | null> {
      const [row] = await executor.select().from(payments).where(eq(payments.id, id)).limit(1);
      return row ? mapPayment(row) : null;
    },

    async findPaymentByBookingId(bookingId: BookingId): Promise<Payment | null> {
      const [row] = await executor
        .select()
        .from(payments)
        .where(eq(payments.bookingId, bookingId))
        .limit(1);
      return row ? mapPayment(row) : null;
    },

    async findPaymentByOrderId(orderId: OrderId): Promise<Payment | null> {
      const [row] = await executor
        .select()
        .from(payments)
        .where(eq(payments.orderId, orderId))
        .limit(1);
      return row ? mapPayment(row) : null;
    },

    async updatePaymentState(
      id: PaymentId,
      state: PaymentState,
      extra?: Partial<
        Pick<
          NewPaymentRow,
          | "heldAt"
          | "releasableAt"
          | "releasedAt"
          | "releaseBasis"
          | "stripePaymentIntentId"
          | "autoReleaseAt"
        >
      >,
    ): Promise<Payment> {
      const [row] = await executor
        .update(payments)
        .set({ state, updatedAt: new Date(), ...extra })
        .where(eq(payments.id, id))
        .returning();
      if (!row) throw new Error("Payment state update returned no row");
      return mapPayment(row);
    },

    async updateStripePaymentIntentId(
      id: PaymentId,
      stripePaymentIntentId: string,
    ): Promise<void> {
      await executor
        .update(payments)
        .set({ stripePaymentIntentId, updatedAt: new Date() })
        .where(eq(payments.id, id));
    },

    async findPaymentByStripePaymentIntentId(
      stripePaymentIntentId: string,
    ): Promise<Payment | null> {
      const [row] = await executor
        .select()
        .from(payments)
        .where(eq(payments.stripePaymentIntentId, stripePaymentIntentId))
        .limit(1);
      return row ? mapPayment(row) : null;
    },

    // ── Transfers ───────────────────────────────────────────────────────────

    async insertTransfer(
      data: Omit<NewTransferRow, "id" | "amountMinor"> & { amount: Money },
    ): Promise<Transfer> {
      const id = newUlid();
      const [row] = await executor
        .insert(transfers)
        .values({ ...data, id, amountMinor: data.amount.amountMinor })
        .returning();
      if (!row) throw new Error("Insert transfer returned no row");
      return mapTransfer(row);
    },

    async findTransfersByPaymentId(paymentId: PaymentId): Promise<Transfer[]> {
      const rows = await executor
        .select()
        .from(transfers)
        .where(eq(transfers.paymentId, paymentId));
      return rows.map(mapTransfer);
    },

    // ── Refunds ─────────────────────────────────────────────────────────────

    async insertRefund(
      data: Omit<NewRefundRow, "id" | "amountMinor" | "vendorShareReturnedMinor"> & {
        amount: Money;
        vendorShareReturned: Money;
      },
    ): Promise<Refund> {
      const id = newUlid();
      const [row] = await executor
        .insert(refunds)
        .values({
          ...data,
          id,
          amountMinor: data.amount.amountMinor,
          vendorShareReturnedMinor: data.vendorShareReturned.amountMinor,
        })
        .returning();
      if (!row) throw new Error("Insert refund returned no row");
      return mapRefund(row);
    },

    async findRefundsByPaymentId(paymentId: PaymentId): Promise<Refund[]> {
      const rows = await executor.select().from(refunds).where(eq(refunds.paymentId, paymentId));
      return rows.map(mapRefund);
    },

    async findPaymentByStripeRefundId(stripeRefundId: string): Promise<Payment | null> {
      const [row] = await executor
        .select({ payment: payments })
        .from(refunds)
        .innerJoin(payments, eq(refunds.paymentId, payments.id))
        .where(eq(refunds.stripeRefundId, stripeRefundId))
        .limit(1);
      return row ? mapPayment(row.payment) : null;
    },

    // ── FeeWaivers ──────────────────────────────────────────────────────────

    async insertFeeWaiver(data: Omit<NewFeeWaiverRow, "id">): Promise<FeeWaiver> {
      const id = newUlid();
      const [row] = await executor
        .insert(feeWaivers)
        .values({ ...data, id })
        .returning();
      if (!row) throw new Error("Insert fee waiver returned no row");
      return mapFeeWaiver(row);
    },

    async findActiveFeeWaiverForVendor(vendorId: VendorId, asOf: Date): Promise<FeeWaiver | null> {
      const rows = await executor
        .select()
        .from(feeWaivers)
        .where(or(eq(feeWaivers.vendorId, vendorId), isNull(feeWaivers.vendorId)));

      const active = rows
        .map(mapFeeWaiver)
        .filter((fw) => fw.startsOn <= asOf && fw.endsOn >= asOf);

      // Prefer vendor-specific waiver over platform-wide waiver
      return active.find((fw) => fw.vendorId !== null) ?? active[0] ?? null;
    },

    async findActiveEarlyAdopterWaiverForVendor(
      vendorId: VendorId,
      asOf: Date,
    ): Promise<FeeWaiver | null> {
      const rows = await executor
        .select()
        .from(feeWaivers)
        .where(
          and(
            eq(feeWaivers.kind, "early_adopter"),
            or(eq(feeWaivers.vendorId, vendorId), isNull(feeWaivers.vendorId)),
          ),
        );

      const active = rows
        .map(mapFeeWaiver)
        .filter((fw) => fw.startsOn <= asOf && fw.endsOn >= asOf);

      return active.find((fw) => fw.vendorId !== null) ?? active[0] ?? null;
    },

    // ── Vendor Earnings ─────────────────────────────────────────────────────

    async getVendorEarnings(
      vendorId: VendorId,
      options?: { cursor?: Date; limit?: number },
    ): Promise<{
      summary: {
        heldMinor: number;
        releasableMinor: number;
        releasedMinor: number;
        refundedMinor: number;
        platformFeesMinor: number;
        pendingCount: number;
        releasedCount: number;
      };
      transactions: Array<{
        id: string;
        bookingId: string | null;
        serviceTitle: string | null;
        amountMinor: number;
        vendorShareMinor: number;
        platformFeeMinor: number;
        state: PaymentState;
        heldAt: string | null;
        releasedAt: string | null;
        releaseBasis: ReleaseBasis | null;
        autoReleaseAt: string | null;
      }>;
      nextCursor: string | null;
    }> {
      const pageSize = Math.min(Math.max(options?.limit ?? 50, 1), 100);

      const summaryRows = await executor
        .select({
          heldMinor:
            sql<number>`COALESCE(SUM(CASE WHEN ${payments.state} = 'held' THEN ${payments.vendorShareMinor} ELSE 0 END), 0)`,
          releasableMinor:
            sql<number>`COALESCE(SUM(CASE WHEN ${payments.state} = 'releasable' THEN ${payments.vendorShareMinor} ELSE 0 END), 0)`,
          releasedMinor:
            sql<number>`COALESCE(SUM(CASE WHEN ${payments.state} = 'released' THEN ${payments.vendorShareMinor} ELSE 0 END), 0)`,
          refundedMinor:
            sql<number>`COALESCE(SUM(CASE WHEN ${payments.state} = 'refunded' THEN ${payments.amountMinor} ELSE 0 END), 0)`,
          platformFeesMinor:
            sql<number>`COALESCE(SUM(CASE WHEN ${payments.state} = 'released' THEN ${payments.platformFeeMinor} ELSE 0 END), 0)`,
          pendingCount:
            sql<number>`COUNT(CASE WHEN ${payments.state} IN ('held', 'releasable', 'processing') THEN 1 END)`,
          releasedCount:
            sql<number>`COUNT(CASE WHEN ${payments.state} = 'released' THEN 1 END)`,
        })
        .from(payments)
        .innerJoin(bookings, eq(payments.bookingId, bookings.id))
        .where(eq(bookings.vendorId, vendorId));

      const raw = summaryRows[0];
      const summary = {
        heldMinor: Number(raw?.heldMinor ?? 0),
        releasableMinor: Number(raw?.releasableMinor ?? 0),
        releasedMinor: Number(raw?.releasedMinor ?? 0),
        refundedMinor: Number(raw?.refundedMinor ?? 0),
        platformFeesMinor: Number(raw?.platformFeesMinor ?? 0),
        pendingCount: Number(raw?.pendingCount ?? 0),
        releasedCount: Number(raw?.releasedCount ?? 0),
      };

      const whereClause = options?.cursor
        ? and(eq(bookings.vendorId, vendorId), lt(payments.createdAt, options.cursor))
        : eq(bookings.vendorId, vendorId);

      const txRows = await executor
        .select({
          id: payments.id,
          bookingId: payments.bookingId,
          serviceTitle: services.title,
          amountMinor: payments.amountMinor,
          vendorShareMinor: payments.vendorShareMinor,
          platformFeeMinor: payments.platformFeeMinor,
          state: payments.state,
          heldAt: payments.heldAt,
          releasedAt: payments.releasedAt,
          releaseBasis: payments.releaseBasis,
          autoReleaseAt: payments.autoReleaseAt,
          createdAt: payments.createdAt,
        })
        .from(payments)
        .innerJoin(bookings, eq(payments.bookingId, bookings.id))
        .leftJoin(services, eq(bookings.serviceId, services.id))
        .where(whereClause)
        .orderBy(desc(payments.createdAt))
        .limit(pageSize + 1);

      const hasMore = txRows.length > pageSize;
      const pageRows = hasMore ? txRows.slice(0, pageSize) : txRows;

      const transactions = pageRows.map((r) => ({
        id: r.id,
        bookingId: r.bookingId ?? null,
        serviceTitle: r.serviceTitle ?? null,
        amountMinor: r.amountMinor,
        vendorShareMinor: r.vendorShareMinor,
        platformFeeMinor: r.platformFeeMinor,
        state: PaymentStateSchema.parse(r.state),
        heldAt: r.heldAt ? r.heldAt.toISOString() : null,
        releasedAt: r.releasedAt ? r.releasedAt.toISOString() : null,
        releaseBasis: r.releaseBasis ?? null,
        autoReleaseAt: r.autoReleaseAt ? r.autoReleaseAt.toISOString() : null,
      }));

      const nextCursor = hasMore
        ? (pageRows[pageRows.length - 1]?.createdAt?.toISOString() ?? null)
        : null;

      return { summary, transactions, nextCursor };
    },

    // ── Vendor Statements & Export (U22) ────────────────────────────────────

    async getVendorStatements(vendorId: VendorId): Promise<
      Array<{
        periodLabel: string;
        periodFrom: string;
        periodTo: string;
        releasedMinor: number;
        platformFeesMinor: number;
        netVendorMinor: number;
        bookingCount: number;
      }>
    > {
      const rows = await executor
        .select({
          month: sql<string>`TO_CHAR(DATE_TRUNC('month', ${payments.releasedAt}), 'YYYY-MM')`,
          releasedMinor: sql<number>`COALESCE(SUM(${payments.vendorShareMinor}), 0)`,
          platformFeesMinor: sql<number>`COALESCE(SUM(${payments.platformFeeMinor}), 0)`,
          bookingCount: sql<number>`COUNT(*)`,
        })
        .from(payments)
        .innerJoin(bookings, eq(payments.bookingId, bookings.id))
        .where(and(eq(bookings.vendorId, vendorId), eq(payments.state, "released")))
        .groupBy(sql`DATE_TRUNC('month', ${payments.releasedAt})`)
        .orderBy(desc(sql`DATE_TRUNC('month', ${payments.releasedAt})`))
        .limit(24);

      return rows
        .filter((r) => r.month != null)
        .map((r) => {
          const [year, mon] = (r.month ?? "").split("-");
          const y = Number(year);
          const m = Number(mon);
          const periodFrom = new Date(Date.UTC(y, m - 1, 1));
          const periodTo = new Date(Date.UTC(y, m, 0));
          const releasedMinor = Number(r.releasedMinor);
          const platformFeesMinor = Number(r.platformFeesMinor);
          return {
            periodLabel: periodFrom.toLocaleString("en-GB", {
              month: "long",
              year: "numeric",
              timeZone: "UTC",
            }),
            periodFrom: periodFrom.toISOString().slice(0, 10),
            periodTo: periodTo.toISOString().slice(0, 10),
            releasedMinor,
            platformFeesMinor,
            netVendorMinor: releasedMinor,
            bookingCount: Number(r.bookingCount),
          };
        });
    },

    async getVendorTransactionsForExport(
      vendorId: VendorId,
      rangeFrom: Date,
      rangeTo: Date,
    ): Promise<
      Array<{
        paymentId: string;
        bookingId: string | null;
        serviceTitle: string | null;
        amountMinor: number;
        vendorShareMinor: number;
        platformFeeMinor: number;
        state: string;
        heldAt: Date | null;
        releasedAt: Date | null;
        releaseBasis: string | null;
      }>
    > {
      const rows = await executor
        .select({
          id: payments.id,
          bookingId: payments.bookingId,
          serviceTitle: services.title,
          amountMinor: payments.amountMinor,
          vendorShareMinor: payments.vendorShareMinor,
          platformFeeMinor: payments.platformFeeMinor,
          state: payments.state,
          heldAt: payments.heldAt,
          releasedAt: payments.releasedAt,
          releaseBasis: payments.releaseBasis,
        })
        .from(payments)
        .innerJoin(bookings, eq(payments.bookingId, bookings.id))
        .leftJoin(services, eq(bookings.serviceId, services.id))
        .where(
          and(
            eq(bookings.vendorId, vendorId),
            gte(payments.createdAt, rangeFrom),
            lte(payments.createdAt, rangeTo),
          ),
        )
        .orderBy(asc(payments.createdAt));

      return rows.map((r) => ({
        paymentId: r.id,
        bookingId: r.bookingId ?? null,
        serviceTitle: r.serviceTitle ?? null,
        amountMinor: r.amountMinor,
        vendorShareMinor: r.vendorShareMinor,
        platformFeeMinor: r.platformFeeMinor,
        state: r.state,
        heldAt: r.heldAt ?? null,
        releasedAt: r.releasedAt ?? null,
        releaseBasis: r.releaseBasis ?? null,
      }));
    },

    async getVendorTaxSummaryForExport(
      vendorId: VendorId,
      rangeFrom: Date,
      rangeTo: Date,
    ): Promise<
      Array<{
        month: string;
        releasedMinor: number;
        platformFeesMinor: number;
        netVendorMinor: number;
        bookingCount: number;
      }>
    > {
      const rows = await executor
        .select({
          month: sql<string>`TO_CHAR(DATE_TRUNC('month', ${payments.releasedAt}), 'YYYY-MM')`,
          releasedMinor: sql<number>`COALESCE(SUM(${payments.vendorShareMinor}), 0)`,
          platformFeesMinor: sql<number>`COALESCE(SUM(${payments.platformFeeMinor}), 0)`,
          bookingCount: sql<number>`COUNT(*)`,
        })
        .from(payments)
        .innerJoin(bookings, eq(payments.bookingId, bookings.id))
        .where(
          and(
            eq(bookings.vendorId, vendorId),
            eq(payments.state, "released"),
            gte(payments.releasedAt, rangeFrom),
            lte(payments.releasedAt, rangeTo),
          ),
        )
        .groupBy(sql`DATE_TRUNC('month', ${payments.releasedAt})`)
        .orderBy(asc(sql`DATE_TRUNC('month', ${payments.releasedAt})`));

      return rows
        .filter((r) => r.month != null)
        .map((r) => {
          const releasedMinor = Number(r.releasedMinor);
          return {
            month: r.month ?? "",
            releasedMinor,
            platformFeesMinor: Number(r.platformFeesMinor),
            netVendorMinor: releasedMinor,
            bookingCount: Number(r.bookingCount),
          };
        });
    },
  };
}

export type PaymentsRepository = ReturnType<typeof createPaymentsRepository>;
