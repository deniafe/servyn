import "server-only";
import { NextResponse } from "next/server";
import { createLogger } from "@servyn/observability";
import { requireAdminApi } from "@/lib/admin-auth";

const logger = createLogger({ service: "web", module: "api.admin.notification-templates.preview" });

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const FIXTURES: Record<string, { subject: string; heading: string; body: string; cta: string }> = {
  "booking.confirmed": {
    subject: "Your booking with Amara Hair Studio is confirmed",
    heading: "Booking confirmed",
    body: "Hi Maya, your Knotless Box Braids appointment on Saturday 19 December at 11:00 is confirmed. Your £85.00 payment is held in protected payment until completion.",
    cta: "View booking details",
  },
  "booking.cancelled": {
    subject: "Booking cancelled — refund initiated",
    heading: "Booking cancelled",
    body: "Your appointment with Amara Hair Studio has been cancelled in accordance with the booking policy. Any applicable refund has been initiated back to your original payment method.",
    cta: "View cancellation summary",
  },
  "booking.reminder": {
    subject: "Reminder: appointment tomorrow at 11:00",
    heading: "Your appointment is tomorrow",
    body: "Just a quick reminder that you are booked with Amara Hair Studio tomorrow at 11:00 in Hulme, Manchester.",
    cta: "View appointment",
  },
  "payment.held": {
    subject: "Protected payment received for booking #01J8...",
    heading: "Payment received & held",
    body: "Customer payment of £85.00 has been captured and held under Servyn protected payment. Funds will be released after service completion.",
    cta: "View vendor dashboard",
  },
  "payment.released": {
    subject: "Payout of £76.50 released to your Stripe account",
    heading: "Payout released",
    body: "Your payout of £76.50 (after £8.50 platform fee) has been transferred to your connected Stripe account.",
    cta: "View earnings",
  },
  "payment.refunded": {
    subject: "Refund of £85.00 issued",
    heading: "Refund processed",
    body: "A refund of £85.00 has been issued to your original payment method. Please allow 3–5 working days for it to appear on your statement.",
    cta: "View receipt",
  },
  "order.confirmed": {
    subject: "Order #ORD-1042 confirmed",
    heading: "Order confirmed",
    body: "Thank you for your order from Lagos Spice Pantry (£34.50). Your seller is preparing your items for dispatch.",
    cta: "Track order",
  },
  "order.shipped": {
    subject: "Your order #ORD-1042 has shipped",
    heading: "Order on its way",
    body: "Good news! Your order from Lagos Spice Pantry has been dispatched via Royal Mail Tracked 48.",
    cta: "Track delivery",
  },
  "review.request": {
    subject: "How was your experience with Amara Hair Studio?",
    heading: "Leave a review",
    body: "Your feedback helps the Servyn community discover trusted Afro-Caribbean specialists. Share a quick rating for your recent appointment.",
    cta: "Write a review",
  },
  "account.mfa_enrolled": {
    subject: "Two-factor authentication enabled on your Servyn account",
    heading: "2FA enabled",
    body: "Two-factor authentication has been enabled on your Servyn account. Your vendor and admin actions are now protected.",
    cta: "Manage security",
  },
  "support.ticket_received": {
    subject: "We received your support request",
    heading: "Support ticket received",
    body: "Thanks for contacting Servyn Support. A member of our team will review your ticket and reply within our target SLA.",
    cta: "View support request",
  },
  "dispute.opened": {
    subject: "A dispute has been opened on booking #01J8...",
    heading: "Dispute opened",
    body: "A dispute has been opened and payment release is paused while our team reviews the submitted evidence.",
    cta: "View dispute",
  },
};

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const gate = await requireAdminApi("admin.notifications.read");
  if (!gate.ok) return gate.response;

  const { id } = await params;

  try {
    const safeId = escapeHtml(id);
    const fixture = FIXTURES[id] ?? {
      subject: `Servyn notification: ${safeId}`,
      heading: safeId,
      body: "Fixture preview for this registered Servyn notification template.",
      cta: "Open in Servyn",
    };

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <style>
    body { margin: 0; font-family: Inter, system-ui, -apple-system, sans-serif; padding: 24px; background: #F6F1E6; color: #182720; }
    .card { background: #FFFDF7; border: 1px solid #E7DFCC; border-radius: 18px; overflow: hidden; max-width: 560px; margin: 0 auto; }
    .band { height: 6px; background: repeating-linear-gradient(90deg, #1A5A3F 0 26px, #F2B84B 26px 52px, #D9481F 52px 78px, #F6F1E6 78px 86px); }
    .hdr { background: #0D3123; color: #F6F1E6; padding: 18px 24px; font-family: Georgia, serif; font-size: 22px; font-weight: 600; }
    .hdr span { color: #F2B84B; }
    .body { padding: 24px; }
    .eyebrow { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.14em; color: #C88A1D; margin: 0 0 6px; }
    h1 { font-family: Georgia, serif; font-size: 22px; margin: 0 0 12px; color: #182720; }
    p { font-size: 14px; line-height: 1.6; color: #33463C; margin: 0 0 18px; }
    .cta { display: inline-block; background: linear-gradient(180deg, #F2B84B, #E9A83B); color: #241A05; text-decoration: none; font-weight: 600; font-size: 13px; padding: 10px 20px; border-radius: 9999px; }
    .meta { border-top: 1px solid #E7DFCC; padding: 14px 24px; font-size: 11.5px; color: #5D6F63; background: #FBF7EC; }
  </style>
</head>
<body>
  <div class="card">
    <div class="band"></div>
    <div class="hdr">Serv<span>yn</span></div>
    <div class="body">
      <p class="eyebrow">Template · ${safeId}</p>
      <h1>${escapeHtml(fixture.heading)}</h1>
      <p>${escapeHtml(fixture.body)}</p>
      <span class="cta">${escapeHtml(fixture.cta)}</span>
    </div>
    <div class="meta">Subject: ${escapeHtml(fixture.subject)}</div>
  </div>
</body>
</html>`;

    return NextResponse.json({ ok: true, data: { html } });
  } catch (err) {
    logger.error("GET /api/v1/admin/notification-templates/[id]/preview failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Failed" } },
      { status: 500 },
    );
  }
}
