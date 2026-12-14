import "server-only";
import { and, desc, eq, inArray } from "drizzle-orm";
import type { DbExecutor } from "@servyn/db";
import {
  addresses,
  auditLog,
  bookings,
  customerProfiles,
  favourites,
  messages,
  notifications,
  orders,
  reviews,
  supportTickets,
  users,
  vendorProfiles,
} from "@servyn/db";
import { newUlid } from "@servyn/core";

export const ERASURE_TICKET_SUBJECT = "Account deletion request";

const ACTIVE_BOOKING_STATES = [
  "requested",
  "accepted",
  "confirmed",
  "in_progress",
  "vendor_complete",
  "disputed",
  "under_review",
] as const;

const ACTIVE_ORDER_STATES = ["pending", "confirmed", "processing", "shipped"] as const;

export interface DeletionBlocker {
  readonly code: "ACTIVE_BOOKINGS" | "ACTIVE_ORDERS";
  readonly message: string;
  readonly count: number;
}

export interface ErasureRequestState {
  readonly ticketId: string;
  readonly state: string;
  readonly createdAt: Date;
}

export interface GdprRepository {
  /** Compile everything we hold about the user into a portable JSON-safe object. */
  collectUserData(userId: string): Promise<Record<string, unknown>>;
  /** Things that must finish before an account can be erased. */
  findDeletionBlockers(userId: string): Promise<DeletionBlocker[]>;
  findOpenErasureRequest(userId: string): Promise<ErasureRequestState | null>;
  createErasureRequest(userId: string, reason: string | null): Promise<ErasureRequestState>;
  recordAudit(
    actorId: string,
    action: string,
    metadata?: Record<string, unknown>,
  ): Promise<void>;
}

export function createGdprRepository(db: DbExecutor): GdprRepository {
  async function vendorProfileIdFor(userId: string): Promise<string | null> {
    const rows = await db
      .select({ id: vendorProfiles.id })
      .from(vendorProfiles)
      .where(eq(vendorProfiles.userId, userId))
      .limit(1);
    return rows[0]?.id ?? null;
  }

  return {
    async collectUserData(userId) {
      const vendorId = await vendorProfileIdFor(userId);
      const [
        userRows,
        profileRows,
        addressRows,
        bookingRows,
        orderRows,
        favouriteRows,
        notificationRows,
        reviewRows,
        sentMessageRows,
      ] = await Promise.all([
        db.select().from(users).where(eq(users.id, userId)).limit(1),
        db.select().from(customerProfiles).where(eq(customerProfiles.userId, userId)),
        db.select().from(addresses).where(eq(addresses.userId, userId)),
        db.select().from(bookings).where(eq(bookings.customerId, userId)),
        db.select().from(orders).where(eq(orders.customerId, userId)),
        db.select().from(favourites).where(eq(favourites.customerId, userId)),
        db.select().from(notifications).where(eq(notifications.userId, userId)),
        db.select().from(reviews).where(eq(reviews.customerId, userId)),
        db.select().from(messages).where(eq(messages.senderId, userId)),
      ]);

      const account = userRows[0];
      return {
        exportedAt: new Date().toISOString(),
        account: account
          ? {
              id: account.id,
              email: account.email,
              phone: account.phone,
              status: account.status,
              consentPreferences: account.consentPreferences,
              notificationPreferences: account.notificationPreferences,
              createdAt: account.createdAt,
            }
          : null,
        customerProfile: profileRows,
        hasVendorProfile: vendorId !== null,
        addresses: addressRows,
        bookings: bookingRows,
        orders: orderRows,
        savedVendors: favouriteRows,
        notifications: notificationRows,
        reviewsWritten: reviewRows,
        messagesSent: sentMessageRows,
      };
    },

    async findDeletionBlockers(userId) {
      const vendorId = await vendorProfileIdFor(userId);
      const blockers: DeletionBlocker[] = [];

      const customerBookings = await db
        .select({ id: bookings.id })
        .from(bookings)
        .where(
          and(eq(bookings.customerId, userId), inArray(bookings.status, [...ACTIVE_BOOKING_STATES])),
        );
      const vendorBookings = vendorId
        ? await db
            .select({ id: bookings.id })
            .from(bookings)
            .where(
              and(
                eq(bookings.vendorId, vendorId),
                inArray(bookings.status, [...ACTIVE_BOOKING_STATES]),
              ),
            )
        : [];
      const bookingCount = customerBookings.length + vendorBookings.length;
      if (bookingCount > 0) {
        blockers.push({
          code: "ACTIVE_BOOKINGS",
          count: bookingCount,
          message: `You have ${bookingCount} booking${bookingCount === 1 ? "" : "s"} still in progress. Complete or cancel ${bookingCount === 1 ? "it" : "them"} first.`,
        });
      }

      const customerOrders = await db
        .select({ id: orders.id })
        .from(orders)
        .where(and(eq(orders.customerId, userId), inArray(orders.status, [...ACTIVE_ORDER_STATES])));
      const sellerOrders = vendorId
        ? await db
            .select({ id: orders.id })
            .from(orders)
            .where(
              and(eq(orders.sellerId, vendorId), inArray(orders.status, [...ACTIVE_ORDER_STATES])),
            )
        : [];
      const orderCount = customerOrders.length + sellerOrders.length;
      if (orderCount > 0) {
        blockers.push({
          code: "ACTIVE_ORDERS",
          count: orderCount,
          message: `You have ${orderCount} order${orderCount === 1 ? "" : "s"} that ${orderCount === 1 ? "is" : "are"} not yet complete. Wait for ${orderCount === 1 ? "it" : "them"} to finish first.`,
        });
      }
      return blockers;
    },

    async findOpenErasureRequest(userId) {
      const rows = await db
        .select()
        .from(supportTickets)
        .where(
          and(
            eq(supportTickets.userId, userId),
            eq(supportTickets.subject, ERASURE_TICKET_SUBJECT),
            inArray(supportTickets.state, ["open", "in_progress"]),
          ),
        )
        .orderBy(desc(supportTickets.createdAt))
        .limit(1);
      const row = rows[0];
      return row ? { ticketId: row.id, state: row.state, createdAt: row.createdAt } : null;
    },

    async createErasureRequest(userId, reason) {
      const id = newUlid();
      const [row] = await db
        .insert(supportTickets)
        .values({
          id,
          userId,
          subject: ERASURE_TICKET_SUBJECT,
          queue: "general",
          body: reason?.trim() ? reason.trim().slice(0, 1000) : null,
        })
        .returning();
      if (!row) throw new Error("Failed to create erasure request");
      return { ticketId: row.id, state: row.state, createdAt: row.createdAt };
    },

    async recordAudit(actorId, action, metadata) {
      await db.insert(auditLog).values({
        id: newUlid(),
        actorId,
        action,
        resourceType: "user",
        resourceId: actorId,
        metadata: metadata ?? null,
        at: Date.now(),
      });
    },
  };
}
