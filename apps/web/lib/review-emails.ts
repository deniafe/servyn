import "server-only";
import { sendPayoutNotificationEmail, type PayoutEmailPayload } from "@/lib/payout-emails";

export { sendPayoutNotificationEmail };

function appUrl(): string {
  return process.env["NEXT_PUBLIC_APP_URL"] ?? "https://servyn.net";
}

export function buildReviewInviteEmail(input: {
  recipientName: string;
  vendorName: string;
  serviceTitle: string;
  bookingId: string;
}): Pick<PayoutEmailPayload, "subject" | "text"> {
  const reviewUrl = `${appUrl()}/bookings/${input.bookingId}/review`;
  return {
    subject: `How was your experience with ${input.vendorName}?`,
    text: [
      `Hi ${input.recipientName},`,
      "",
      `Your booking for "${input.serviceTitle}" with ${input.vendorName} is now complete.`,
      `We'd love to hear how it went — your review helps others in the community find great providers.`,
      "",
      `Leave a review (takes about a minute):`,
      reviewUrl,
      "",
      `Reviews are checked before appearing publicly.`,
      "",
      `— SERVYN LTD`,
    ].join("\n"),
  };
}
