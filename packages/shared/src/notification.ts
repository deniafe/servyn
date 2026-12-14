import { z } from "zod";

// ── Notification preferences ──────────────────────────────────────────────────
// Stored in users.notification_preferences jsonb.
// Default: email on, sms off (opt-in), push off (opt-in).

export const NotificationPreferencesSchema = z
  .object({
    email: z.boolean().default(true),
    sms: z.boolean().default(false),
    push: z.boolean().default(false),
    // Per-event-type overrides. Key = NotificationEventType.
    overrides: z
      .record(
        z.string(),
        z.object({
          email: z.boolean().optional(),
          sms: z.boolean().optional(),
          push: z.boolean().optional(),
        }),
      )
      .default({}),
  })
  .default({ email: true, sms: false, push: false, overrides: {} });

export type NotificationPreferences = z.infer<typeof NotificationPreferencesSchema>;

// ── Canonical notification event types ───────────────────────────────────────

export const NOTIFICATION_EVENT_TYPES = [
  "booking_requested",
  "booking_accepted",
  "booking_confirmed",
  "booking_declined",
  "booking_reminder",
  "booking_cancelled",
  "booking_completed",
  "payout_released",
  "payout_paused",
  "auto_release_warning",
  "dispute_opened",
  "dispute_updated",
  "dispute_resolved",
  "review_invited",
  "new_message",
  "quote_received",
  "quote_accepted",
  "policy_updated",
  "security_alert",
  "data_export_ready",
  "account_deletion_confirmed",
  "verification_expiry_warning",
  "verification_submitted",
  "safeguarding_report_received",
  "bulk_enquiry_received",
  "stock_alert_confirmed",
  "order_placed",
  "order_shipped",
  "order_delivered",
  "order_cancelled",
  "bulk_enquiry_quoted",
  "bulk_enquiry_declined",
  "return_requested",
  "order_payment_released",
] as const;

export const NotificationEventTypeSchema = z.enum(NOTIFICATION_EVENT_TYPES);
export type NotificationEventType = z.infer<typeof NotificationEventTypeSchema>;

// ── Inngest event payload for notification/send ────────────────────────────────

export const NotificationSendEventSchema = z.object({
  userId: z.string().min(1),
  eventType: NotificationEventTypeSchema,
  channels: z.array(z.enum(["email", "sms", "push", "in_app"])),
  email: z
    .object({
      to: z.string().email(),
      subject: z.string(),
      text: z.string(),
    })
    .optional(),
  inApp: z
    .object({
      title: z.string(),
      body: z.string(),
      url: z.string().optional(),
    })
    .optional(),
});

export type NotificationSendEvent = z.infer<typeof NotificationSendEventSchema>;

// ── Response DTOs ─────────────────────────────────────────────────────────────

export const NotificationItemSchema = z.object({
  id: z.string(),
  channel: z.enum(["email", "sms", "push", "in_app"]),
  type: z.string(),
  title: z.string().optional(),
  body: z.string().optional(),
  url: z.string().optional(),
  readAt: z.string().nullable(),
  createdAt: z.string(),
});

export type NotificationItem = z.infer<typeof NotificationItemSchema>;

export const NotificationListResponseSchema = z.object({
  items: z.array(NotificationItemSchema),
  nextCursor: z.string().nullable(),
});

export type NotificationListResponse = z.infer<typeof NotificationListResponseSchema>;

// ── Preferences PATCH body ────────────────────────────────────────────────────

export const NotificationPreferencesPatchSchema = z
  .object({
    email: z.boolean().optional(),
    sms: z.boolean().optional(),
    push: z.boolean().optional(),
    overrides: z
      .record(
        z.string(),
        z.object({
          email: z.boolean().optional(),
          sms: z.boolean().optional(),
          push: z.boolean().optional(),
        }),
      )
      .optional(),
  })
  .strict();

export type NotificationPreferencesPatch = z.infer<typeof NotificationPreferencesPatchSchema>;
