import "server-only";
import { and, eq, isNull, lt, desc } from "drizzle-orm";
import type { DbExecutor } from "@servyn/db";
import { notifications, type NotificationRow, type NewNotificationRow } from "@servyn/db";
import {
  asNotificationId,
  asUserId,
  newUlid,
  type NotificationId,
  type UserId,
} from "@servyn/core";
import {
  NotificationChannelSchema,
  NotificationPayloadSchema,
  type NotificationChannel,
  type NotificationPayload,
} from "./schema";

export interface Notification {
  id: NotificationId;
  userId: UserId;
  channel: NotificationChannel;
  type: string;
  payload: NotificationPayload;
  readAt: Date | null;
  createdAt: Date;
}

export function mapNotification(row: NotificationRow): Notification {
  return {
    id: asNotificationId(row.id),
    userId: asUserId(row.userId),
    channel: NotificationChannelSchema.parse(row.channel),
    type: row.type,
    payload: NotificationPayloadSchema.parse(row.payload),
    readAt: row.readAt ?? null,
    createdAt: row.createdAt,
  };
}

export function createNotificationsRepository(executor: DbExecutor) {
  return {
    async insertNotification(
      data: Omit<NewNotificationRow, "id" | "payload"> & { payload: NotificationPayload },
    ): Promise<Notification> {
      const id = newUlid();
      const [row] = await executor
        .insert(notifications)
        .values({ ...data, id, payload: data.payload })
        .returning();
      if (!row) throw new Error("Insert notification returned no row");
      return mapNotification(row);
    },

    async findUnreadByUserId(userId: UserId): Promise<Notification[]> {
      const rows = await executor
        .select()
        .from(notifications)
        .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)));
      return rows.map(mapNotification);
    },

    async findPagedByUserId(
      userId: UserId,
      opts: { limit: number; before?: string },
    ): Promise<Notification[]> {
      const cap = Math.min(opts.limit, 50);
      const conditions = [eq(notifications.userId, userId)];
      if (opts.before) {
        conditions.push(lt(notifications.createdAt, new Date(opts.before)));
      }
      const rows = await executor
        .select()
        .from(notifications)
        .where(and(...conditions))
        .orderBy(desc(notifications.createdAt))
        .limit(cap);
      return rows.map(mapNotification);
    },

    async markAsRead(id: NotificationId): Promise<Notification> {
      const [row] = await executor
        .update(notifications)
        .set({ readAt: new Date() })
        .where(eq(notifications.id, id))
        .returning();
      if (!row) throw new Error("Mark notification read returned no row");
      return mapNotification(row);
    },

    async markAllReadForUser(userId: UserId): Promise<void> {
      await executor
        .update(notifications)
        .set({ readAt: new Date() })
        .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)));
    },

    /**
     * Find a single notification by its ID, verifying it belongs to the given
     * user. Returns null if not found or the notification belongs to another user.
     */
    async findByIdForUser(
      id: NotificationId,
      userId: UserId,
    ): Promise<Notification | null> {
      const [row] = await executor
        .select()
        .from(notifications)
        .where(and(eq(notifications.id, id), eq(notifications.userId, userId)))
        .limit(1);
      return row ? mapNotification(row) : null;
    },
  };
}

export type NotificationsRepository = ReturnType<typeof createNotificationsRepository>;
