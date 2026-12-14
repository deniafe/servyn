export interface AdminNotificationTemplateDef {
  id: string;
  dbTypes: string[];
  description: string;
  channels: string[];
}

export const ADMIN_NOTIFICATION_TEMPLATES: AdminNotificationTemplateDef[] = [
  {
    id: "booking.confirmed",
    dbTypes: ["booking.confirmed", "BookingConfirmed"],
    description: "Sent to customer when a booking is confirmed by the vendor.",
    channels: ["email", "in_app"],
  },
  {
    id: "booking.cancelled",
    dbTypes: ["booking.cancelled", "BookingCancelled"],
    description: "Sent to both parties when a booking is cancelled.",
    channels: ["email", "in_app"],
  },
  {
    id: "booking.reminder",
    dbTypes: ["booking.reminder", "BookingReminder"],
    description: "24-hour reminder sent to customer before their appointment.",
    channels: ["email", "push"],
  },
  {
    id: "payment.held",
    dbTypes: ["payment.held", "PaymentHeld"],
    description: "Notifies vendor that payment is held pending completion.",
    channels: ["email", "in_app"],
  },
  {
    id: "payment.released",
    dbTypes: ["payment.released", "PaymentReleased", "PayoutReleased"],
    description: "Notifies vendor that protected payment has been released.",
    channels: ["email", "in_app"],
  },
  {
    id: "payment.refunded",
    dbTypes: ["payment.refunded", "PaymentRefunded"],
    description: "Notifies customer that a refund has been issued.",
    channels: ["email", "in_app"],
  },
  {
    id: "order.confirmed",
    dbTypes: ["order.confirmed", "OrderConfirmed", "order_confirmed"],
    description: "Sent to customer when an order is confirmed by the seller.",
    channels: ["email", "in_app"],
  },
  {
    id: "order.shipped",
    dbTypes: ["order.shipped", "OrderShipped", "order_shipped"],
    description: "Sent to customer with shipping details when an order ships.",
    channels: ["email", "in_app"],
  },
  {
    id: "review.request",
    dbTypes: ["review.request", "ReviewRequest", "review_invite", "ReviewReceived"],
    description: "Requests a review from customer 24 hours after completion.",
    channels: ["email", "in_app"],
  },
  {
    id: "account.mfa_enrolled",
    dbTypes: ["account.mfa_enrolled", "MfaEnrolled"],
    description: "Confirms MFA enrolment to the user.",
    channels: ["email"],
  },
  {
    id: "support.ticket_received",
    dbTypes: ["support.ticket_received", "SupportTicketReceived"],
    description: "Auto-acknowledgement when a support ticket is received.",
    channels: ["email"],
  },
  {
    id: "dispute.opened",
    dbTypes: ["dispute.opened", "DisputeOpened", "dispute_opened"],
    description: "Notifies both parties when a dispute is opened.",
    channels: ["email", "in_app"],
  },
];
