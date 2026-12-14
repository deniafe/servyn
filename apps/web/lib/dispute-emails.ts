import "server-only";
import { sendEmail } from "@/lib/email";
function pence(minor: number): string {
  return `£${(minor / 100).toFixed(2)}`;
}

export function buildDisputeResolvedCustomerEmail(input: {
  recipientName: string;
  serviceTitle: string;
  bookingRef: string;
  outcome: "vendor_favour" | "customer_favour" | "partial";
  refundMinor: number;
  transferMinor: number;
}): { subject: string; text: string } {
  let outcomeText: string;
  if (input.outcome === "customer_favour") {
    outcomeText = `Our review team found in your favour. A refund of ${pence(input.refundMinor)} has been issued to your original payment method (allow 5–10 business days).`;
  } else if (input.outcome === "vendor_favour") {
    outcomeText = `Our review team found in the vendor's favour. The protected payment has been released to the vendor.`;
  } else {
    outcomeText = `Our review team has resolved this dispute. A partial refund of ${pence(input.refundMinor)} has been issued to you, and ${pence(input.transferMinor)} has been released to the vendor.`;
  }

  return {
    subject: `Your dispute for "${input.serviceTitle}" has been resolved (${input.bookingRef})`,
    text: [
      `Hi ${input.recipientName},`,
      "",
      outcomeText,
      "",
      `You can view the outcome and your booking details on Servyn:`,
      `${process.env["NEXT_PUBLIC_APP_URL"] ?? "https://servyn.net"}/bookings/${input.bookingRef}/outcome`,
      "",
      `If you have any questions, please contact our support team.`,
      "",
      `— SERVYN LTD`,
    ].join("\n"),
  };
}

export function buildDisputeResolvedVendorEmail(input: {
  vendorName: string;
  serviceTitle: string;
  bookingRef: string;
  outcome: "vendor_favour" | "customer_favour" | "partial";
  refundMinor: number;
  transferMinor: number;
}): { subject: string; text: string } {
  let outcomeText: string;
  if (input.outcome === "vendor_favour") {
    outcomeText = `Our review team found in your favour. The protected payment (${pence(input.transferMinor)}) has been released to your Stripe account and will reach your bank on Stripe's standard schedule.`;
  } else if (input.outcome === "customer_favour") {
    outcomeText = `Our review team found in the customer's favour. The protected payment has been refunded to the customer. No funds have been transferred to your account for this booking.`;
  } else {
    outcomeText = `Our review team has resolved this dispute with a partial outcome. ${pence(input.transferMinor)} has been released to your Stripe account; ${pence(input.refundMinor)} has been refunded to the customer.`;
  }

  return {
    subject: `Dispute resolved for booking ${input.bookingRef} — ${input.serviceTitle}`,
    text: [
      `Hi ${input.vendorName},`,
      "",
      outcomeText,
      "",
      `You can view the booking and dispute details on Servyn:`,
      `${process.env["NEXT_PUBLIC_APP_URL"] ?? "https://servyn.net"}/vendor/disputes`,
      "",
      `If you have any questions, please contact our support team.`,
      "",
      `— SERVYN LTD`,
    ].join("\n"),
  };
}

export async function sendDisputeNotificationEmail(payload: {
  to: string;
  subject: string;
  text: string;
}): Promise<boolean> {
  return sendEmail(payload);
}
