import "server-only";
import { and, desc, eq, gte, lte } from "drizzle-orm";
import type { DbExecutor } from "@servyn/db";
import {
  disputes,
  evidence,
  bookings,
  services,
  payments,
  auditLog,
  vendorProfiles,
  customerProfiles,
  type DisputeRow,
  type NewDisputeRow,
  type EvidenceRow,
  type NewEvidenceRow,
} from "@servyn/db";
import {
  asDisputeId,
  asEvidenceId,
  asBookingId,
  asUserId,
  newUlid,
  type DisputeId,
  type EvidenceId,
  type BookingId,
  type UserId,
  type VendorId,
} from "@servyn/core";
import {
  DisputeStateSchema,
  type DisputeReason,
  type DisputeState,
  type EvidenceKind,
} from "./schema";

// ── Domain types ──────────────────────────────────────────────────────────────

export interface Dispute {
  id: DisputeId;
  bookingId: BookingId;
  openedBy: UserId;
  reason: DisputeReason;
  description: string;
  state: DisputeState;
  openedAt: Date;
  resolvedAt: Date | null;
  reasonCode: string | null;
  adminNote: string | null;
  resolvedBy: UserId | null;
  refundMinor: number | null;
  transferMinor: number | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface Evidence {
  id: EvidenceId;
  disputeId: DisputeId;
  submittedBy: UserId;
  kind: EvidenceKind;
  objectKey: string | null;
  body: string | null;
  createdAt: Date;
}

export interface DisputeWithBooking extends Dispute {
  serviceTitle: string;
  vendorName: string;
  customerName: string;
  scheduledAt: Date;
  paymentState: string | null;
  amountMinor: number;
}

export interface AdminDisputeFilters {
  state?: DisputeState | "all";
  /** Inclusive lower bound on `disputes.opened_at` (U16 spec: date-range filter). */
  openedFrom?: Date;
  /** Inclusive upper bound on `disputes.opened_at` (U16 spec: date-range filter). */
  openedTo?: Date;
}

export interface AuditLogEntry {
  actorId: UserId;
  action: string;
  resourceType: string;
  resourceId: string;
  metadata?: Record<string, unknown>;
}

// ── Mappers ───────────────────────────────────────────────────────────────────

export function mapDispute(row: DisputeRow): Dispute {
  return {
    id: asDisputeId(row.id),
    bookingId: asBookingId(row.bookingId),
    openedBy: asUserId(row.openedBy),
    reason: row.reason,
    description: row.description,
    state: DisputeStateSchema.parse(row.state),
    openedAt: row.openedAt,
    resolvedAt: row.resolvedAt ?? null,
    reasonCode: row.reasonCode ?? null,
    adminNote: row.adminNote ?? null,
    resolvedBy: row.resolvedBy ? asUserId(row.resolvedBy) : null,
    refundMinor: row.refundMinor ?? null,
    transferMinor: row.transferMinor ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function mapEvidence(row: EvidenceRow): Evidence {
  return {
    id: asEvidenceId(row.id),
    disputeId: asDisputeId(row.disputeId),
    submittedBy: asUserId(row.submittedBy),
    kind: row.kind,
    objectKey: row.objectKey ?? null,
    body: row.body ?? null,
    createdAt: row.createdAt,
  };
}

// ── Repository ────────────────────────────────────────────────────────────────

export function createDisputesRepository(executor: DbExecutor) {
  return {
    async insertDispute(data: Omit<NewDisputeRow, "id">): Promise<Dispute> {
      const id = newUlid();
      const [row] = await executor
        .insert(disputes)
        .values({ ...data, id })
        .returning();
      if (!row) throw new Error("Insert dispute returned no row");
      return mapDispute(row);
    },

    async findDisputeById(id: DisputeId): Promise<Dispute | null> {
      const [row] = await executor.select().from(disputes).where(eq(disputes.id, id)).limit(1);
      return row ? mapDispute(row) : null;
    },

    async findDisputesByBookingId(bookingId: BookingId): Promise<Dispute[]> {
      const rows = await executor.select().from(disputes).where(eq(disputes.bookingId, bookingId));
      return rows.map(mapDispute);
    },

    /** Any dispute that still blocks a payment release (U15 auto-release gate). */
    async findOpenDisputeByBookingId(bookingId: BookingId): Promise<Dispute | null> {
      const rows = await executor
        .select()
        .from(disputes)
        .where(eq(disputes.bookingId, bookingId));
      const open = rows
        .map(mapDispute)
        .find((d) => d.state === "open" || d.state === "under_review");
      return open ?? null;
    },

    async updateDisputeState(
      id: DisputeId,
      state: DisputeState,
      extra?: {
        resolvedAt?: Date;
        reasonCode?: string;
        adminNote?: string;
        resolvedBy?: UserId;
        refundMinor?: number;
        transferMinor?: number;
      },
    ): Promise<Dispute> {
      const [row] = await executor
        .update(disputes)
        .set({
          state,
          resolvedAt: extra?.resolvedAt,
          reasonCode: extra?.reasonCode,
          adminNote: extra?.adminNote,
          resolvedBy: extra?.resolvedBy,
          refundMinor: extra?.refundMinor,
          transferMinor: extra?.transferMinor,
          updatedAt: new Date(),
        })
        .where(eq(disputes.id, id))
        .returning();
      if (!row) throw new Error("Dispute update returned no row");
      return mapDispute(row);
    },

    async insertEvidence(data: Omit<NewEvidenceRow, "id">): Promise<Evidence> {
      const id = newUlid();
      const [row] = await executor
        .insert(evidence)
        .values({ ...data, id })
        .returning();
      if (!row) throw new Error("Insert evidence returned no row");
      return mapEvidence(row);
    },

    async findEvidenceByDisputeId(disputeId: DisputeId): Promise<Evidence[]> {
      const rows = await executor
        .select()
        .from(evidence)
        .where(eq(evidence.disputeId, disputeId))
        .orderBy(evidence.createdAt);
      return rows.map(mapEvidence);
    },

    // ── U16 additions ─────────────────────────────────────────────────────────

    async findDisputesByCustomerId(customerId: UserId): Promise<DisputeWithBooking[]> {
      // Disputes where openedBy = customerId (customers open disputes)
      const rows = await executor
        .select({
          d: disputes,
          b: bookings,
          s: services,
          vp: vendorProfiles,
          cp: customerProfiles,
          p: payments,
        })
        .from(disputes)
        .innerJoin(bookings, eq(disputes.bookingId, bookings.id))
        .innerJoin(services, eq(bookings.serviceId, services.id))
        .leftJoin(vendorProfiles, eq(bookings.vendorId, vendorProfiles.id))
        .leftJoin(customerProfiles, eq(bookings.customerId, customerProfiles.userId))
        .leftJoin(payments, eq(payments.bookingId, bookings.id))
        .where(eq(disputes.openedBy, customerId as string))
        .orderBy(desc(disputes.openedAt));

      return rows.map((r) => ({
        ...mapDispute(r.d),
        serviceTitle: r.s.title,
        vendorName: r.vp?.businessName ?? "Vendor",
        customerName: r.cp?.displayName ?? "Customer",
        scheduledAt: r.b.scheduledAt,
        paymentState: r.p?.state ?? null,
        amountMinor: r.b.grossPriceMinor,
      }));
    },

    async findDisputesByVendorId(vendorId: VendorId): Promise<DisputeWithBooking[]> {
      // Disputes on bookings belonging to this vendor
      const rows = await executor
        .select({
          d: disputes,
          b: bookings,
          s: services,
          vp: vendorProfiles,
          cp: customerProfiles,
          p: payments,
        })
        .from(disputes)
        .innerJoin(bookings, eq(disputes.bookingId, bookings.id))
        .innerJoin(services, eq(bookings.serviceId, services.id))
        .leftJoin(vendorProfiles, eq(bookings.vendorId, vendorProfiles.id))
        .leftJoin(customerProfiles, eq(bookings.customerId, customerProfiles.userId))
        .leftJoin(payments, eq(payments.bookingId, bookings.id))
        .where(eq(bookings.vendorId, vendorId as string))
        .orderBy(desc(disputes.openedAt));

      return rows.map((r) => ({
        ...mapDispute(r.d),
        serviceTitle: r.s.title,
        vendorName: r.vp?.businessName ?? "Vendor",
        customerName: r.cp?.displayName ?? "Customer",
        scheduledAt: r.b.scheduledAt,
        paymentState: r.p?.state ?? null,
        amountMinor: r.b.grossPriceMinor,
      }));
    },

    async findDisputesForAdmin(filters: AdminDisputeFilters): Promise<DisputeWithBooking[]> {
      const rows = await executor
        .select({
          d: disputes,
          b: bookings,
          s: services,
          vp: vendorProfiles,
          cp: customerProfiles,
          p: payments,
        })
        .from(disputes)
        .innerJoin(bookings, eq(disputes.bookingId, bookings.id))
        .innerJoin(services, eq(bookings.serviceId, services.id))
        .leftJoin(vendorProfiles, eq(bookings.vendorId, vendorProfiles.id))
        .leftJoin(customerProfiles, eq(bookings.customerId, customerProfiles.userId))
        .leftJoin(payments, eq(payments.bookingId, bookings.id))
        .where(
          and(
            filters.state && filters.state !== "all"
              ? eq(disputes.state, filters.state)
              : undefined,
            filters.openedFrom ? gte(disputes.openedAt, filters.openedFrom) : undefined,
            filters.openedTo ? lte(disputes.openedAt, filters.openedTo) : undefined,
          ),
        )
        .orderBy(desc(disputes.openedAt));

      return rows.map((r) => ({
        ...mapDispute(r.d),
        serviceTitle: r.s.title,
        vendorName: r.vp?.businessName ?? "Vendor",
        customerName: r.cp?.displayName ?? "Customer",
        scheduledAt: r.b.scheduledAt,
        paymentState: r.p?.state ?? null,
        amountMinor: r.b.grossPriceMinor,
      }));
    },

    async findDisputeDetailForAdmin(id: DisputeId): Promise<
      | (DisputeWithBooking & {
          evidenceList: Evidence[];
          payment: {
            id: string;
            state: string;
            amountMinor: number;
            vendorShareMinor: number;
            stripePaymentIntentId: string | null;
          } | null;
          vendorStripeAccountId: string | null;
          customerUserId: UserId;
          vendorUserId: UserId | null;
        })
      | null
    > {
      const rows = await executor
        .select({
          d: disputes,
          b: bookings,
          s: services,
          vp: vendorProfiles,
          cp: customerProfiles,
          p: payments,
        })
        .from(disputes)
        .innerJoin(bookings, eq(disputes.bookingId, bookings.id))
        .innerJoin(services, eq(bookings.serviceId, services.id))
        .leftJoin(vendorProfiles, eq(bookings.vendorId, vendorProfiles.id))
        .leftJoin(customerProfiles, eq(bookings.customerId, customerProfiles.userId))
        .leftJoin(payments, eq(payments.bookingId, bookings.id))
        .where(eq(disputes.id, id as string))
        .limit(1);

      const row = rows[0];
      if (!row) return null;

      const evidenceList = await executor
        .select()
        .from(evidence)
        .where(eq(evidence.disputeId, id as string))
        .orderBy(evidence.createdAt);

      return {
        ...mapDispute(row.d),
        serviceTitle: row.s.title,
        vendorName: row.vp?.businessName ?? "Vendor",
        customerName: row.cp?.displayName ?? "Customer",
        scheduledAt: row.b.scheduledAt,
        paymentState: row.p?.state ?? null,
        amountMinor: row.b.grossPriceMinor,
        evidenceList: evidenceList.map(mapEvidence),
        payment: row.p
          ? {
              id: row.p.id,
              state: row.p.state,
              amountMinor: row.p.amountMinor,
              vendorShareMinor: row.p.vendorShareMinor,
              stripePaymentIntentId: row.p.stripePaymentIntentId ?? null,
            }
          : null,
        vendorStripeAccountId: row.vp?.stripeAccountId ?? null,
        customerUserId: asUserId(row.b.customerId),
        vendorUserId: row.vp ? asUserId(row.vp.userId) : null,
      };
    },

    async insertAuditLog(entry: AuditLogEntry): Promise<string> {
      const id = newUlid();
      await executor.insert(auditLog).values({
        id,
        actorId: entry.actorId as string,
        action: entry.action,
        resourceType: entry.resourceType,
        resourceId: entry.resourceId,
        metadata: entry.metadata ?? null,
        at: Date.now(),
      });
      return id;
    },
  };
}

export type DisputesRepository = ReturnType<typeof createDisputesRepository>;
