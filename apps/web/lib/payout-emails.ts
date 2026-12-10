import "server-only";
import { createLogger } from "@servyn/observability";

const log = createLogger({ service: "web", module: "payout-emails" });

export interface PayoutEmailPayload {
  to: string;
  subject: string;
  text: string;
}

export async function sendPayoutNotificationEmail(
  payload: PayoutEmailPayload,
): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL || "Servyn <notifications@servyn.net>";

  if (!apiKey) {
    log.info("payout email logged (RESEND_API_KEY not configured)", {
      to: payload.to,
      subject: payload.subject,
    });
    return false;
  }

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [payload.to],
        subject: payload.subject,
        text: payload.text,
      }),
    });

    if (!res.ok) {
      log.warn("resend email request failed", {
        status: res.status,
        subject: payload.subject,
      });
      return false;
    }

    log.info("payout email sent", { subject: payload.subject });
    return true;
  } catch (err) {
    log.warn("payout email error", {
      subject: payload.subject,
      error: err instanceof Error ? err.message : String(err),
    });
    return false;
  }
}

export function buildFirstConfirmationEmail(input: {
  recipientName: string;
  confirmedByName: string;
  title: string;
  refId: string;
  amountLabel: string;
}): { subject: string; text: string } {
  return {
    subject: `Action needed: ${input.confirmedByName} confirmed ${input.title} (${input.refId})`,
    text: [
      `Hi ${input.recipientName},`,
      "",
      `${input.confirmedByName} has confirmed completion for "${input.title}" (${input.refId}).`,
      "",
      `If you also confirm, the protected payment (${input.amountLabel}) is released to the vendor straight away.`,
      `Otherwise, it will automatically release in 48 hours unless you report an issue in your Servyn chat.`,
      "",
      `— SERVYN LTD`,
    ].join("\n"),
  };
}

export function build24hReminderEmail(input: {
  recipientName: string;
  title: string;
  refId: string;
  amountLabel: string;
}): { subject: string; text: string } {
  return {
    subject: `Reminder: 24 hours left before payout for ${input.title} (${input.refId})`,
    text: [
      `Hi ${input.recipientName},`,
      "",
      `This is your 24-hour reminder for "${input.title}" (${input.refId}).`,
      `The protected payment (${input.amountLabel}) will automatically release in 24 hours unless you confirm earlier or report an issue in Servyn chat.`,
      "",
      `— SERVYN LTD`,
    ].join("\n"),
  };
}

// ── U15 booking-scoped completion / release emails ────────────────────────────

export function buildCompletionActionEmail(input: {
  recipientName: string;
  vendorName: string;
  serviceTitle: string;
  bookingId: string;
  amountLabel: string;
  confirmationUrl: string;
}): { subject: string; text: string } {
  return {
    subject: `Action needed: confirm your booking with ${input.vendorName} is complete`,
    text: [
      `Hi ${input.recipientName},`,
      "",
      `${input.vendorName} has marked "${input.serviceTitle}" as complete (ref ${input.bookingId}).`,
      "",
      `If everything was satisfactory, confirm now and the protected payment (${input.amountLabel}) is released to the vendor straight away:`,
      input.confirmationUrl,
      "",
      `If you do nothing, the payment will automatically release 48 hours after the vendor marked the service complete — unless you report a problem first.`,
      "",
      `— SERVYN LTD`,
    ].join("\n"),
  };
}

export function buildAutoReleaseWarningEmail(input: {
  recipientName: string;
  serviceTitle: string;
  bookingId: string;
  amountLabel: string;
  confirmationUrl: string;
}): { subject: string; text: string } {
  return {
    subject: `24 hours left: payout for "${input.serviceTitle}" releases soon`,
    text: [
      `Hi ${input.recipientName},`,
      "",
      `This is your 24-hour reminder for "${input.serviceTitle}" (ref ${input.bookingId}).`,
      `The protected payment (${input.amountLabel}) will automatically release to the vendor in about 24 hours — unless you confirm earlier or report a problem.`,
      "",
      `Confirm or report a problem:`,
      input.confirmationUrl,
      "",
      `— SERVYN LTD`,
    ].join("\n"),
  };
}

export function buildPayoutReleasedEmail(input: {
  vendorName: string;
  serviceTitle: string;
  bookingId: string;
  vendorShareLabel: string;
  releasedByCustomerConfirmation: boolean;
}): { subject: string; text: string } {
  return {
    subject: `Payout released: ${input.vendorShareLabel} for "${input.serviceTitle}"`,
    text: [
      `Hi ${input.vendorName},`,
      "",
      `The protected payment for "${input.serviceTitle}" (ref ${input.bookingId}) has been released.`,
      `Your share (${input.vendorShareLabel}) ${
        input.releasedByCustomerConfirmation
          ? "was released after the customer confirmed the service was satisfactory."
          : "was released automatically after the 48-hour confirmation window with no problem reported."
      }`,
      "",
      `Payouts reach your bank account on Stripe's standard schedule (usually 2–7 business days depending on your account).`,
      "",
      `— SERVYN LTD`,
    ].join("\n"),
  };
}

export function buildPayoutPausedEmail(input: {
  bookingRef: string;
  reason: string;
}): { subject: string; text: string } {
  return {
    subject: `Payout paused: a problem was reported (${input.bookingRef})`,
    text: [
      `Hello,`,
      "",
      `A problem was reported for booking ${input.bookingRef} (${input.reason.replace(/_/g, " ")}).`,
      `The protected payment is paused while we look into it — nothing will be released automatically.`,
      "",
      `We'll review the details and be in touch through Servyn chat. You can add more information there at any time.`,
      "",
      `— SERVYN LTD`,
    ].join("\n"),
  };
}
