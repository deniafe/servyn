import { describe, expect, it } from "vitest";
import { sanitizeTextForLlm } from "../../sanitize";
import {
  AdminHealthBriefingSchema,
  adminHealthBriefingPrompt,
} from "./health-briefing";
import {
  AdminSupportDraftSchema,
  adminSupportDraftPrompt,
} from "./support-draft";
import {
  AdminDisputeSummarySchema,
  adminDisputeSummaryPrompt,
} from "./dispute-summary";
import {
  AdminModerationTriageSchema,
  adminModerationTriagePrompt,
} from "./moderation-triage";

describe("sanitizeTextForLlm", () => {
  it("redacts emails, phone numbers, card numbers, and postcodes when enabled", () => {
    const raw = "Contact me at test@example.com or +44 7700 900123 at M14 5TP";
    const sanitized = sanitizeTextForLlm(raw, { redactPostcodes: true });
    expect(sanitized).not.toContain("test@example.com");
    expect(sanitized).not.toContain("7700");
    expect(sanitized).not.toContain("M14 5TP");
    expect(sanitized).toContain("[redacted]");
    expect(sanitized).toContain("[redacted-postcode]");
  });
});

describe("Admin AI prompt builders & schemas", () => {
  it("validates AdminHealthBriefingSchema and builds prompt", () => {
    const prompt = adminHealthBriefingPrompt({
      openDisputes: 2,
      allowedAreas: ["disputes"],
    });
    expect(prompt).toContain("openDisputes");

    const parsed = AdminHealthBriefingSchema.parse({
      status: "needs_attention",
      headline: "2 open disputes need attention",
      summary: "Review disputes older than 48 hours.",
      actions: [
        {
          severity: "high",
          title: "Resolve 2 open disputes",
          whyItMatters: "Approaching SLA window.",
          suggestedAction: "Open the disputes queue and review evidence.",
          href: "/admin/disputes",
          area: "disputes",
        },
      ],
    });
    expect(parsed.actions).toHaveLength(1);
  });

  it("sanitizes support ticket PII in adminSupportDraftPrompt", () => {
    const prompt = adminSupportDraftPrompt({
      subject: "Refund for jane@example.com",
      body: "Call me on 07700900123",
      queue: "payments",
      state: "open",
      notes: [],
    });
    expect(prompt).not.toContain("jane@example.com");
    expect(prompt).not.toContain("07700900123");

    const parsed = AdminSupportDraftSchema.parse({
      urgency: "medium",
      category: "payment_hold",
      summary: "Customer asks about a protected payment refund.",
      suggestedQueue: "payments",
      draftReply: "Thank you for reaching out. We are reviewing your protected payment.",
      internalChecklist: ["Check Stripe payment intent state"],
    });
    expect(parsed.suggestedQueue).toBe("payments");
  });

  it("sanitizes dispute PII in adminDisputeSummaryPrompt", () => {
    const prompt = adminDisputeSummaryPrompt({
      reason: "no_show",
      description: "Vendor never arrived at M14 5TP, email bob@test.co.uk",
      serviceTitle: "Knotless Braids",
      amountMinor: 7500,
      paymentState: "held",
      scheduledAt: "2026-12-10T10:00:00.000Z",
      openedAt: "2026-12-10T14:00:00.000Z",
      evidence: [],
      bookingEvents: [],
    });
    expect(prompt).not.toContain("bob@test.co.uk");
    expect(prompt).not.toContain("M14 5TP");

    const parsed = AdminDisputeSummarySchema.parse({
      neutralSummary: "Customer reports a no-show for Knotless Braids (£75.00).",
      customerPosition: "Vendor did not attend.",
      vendorPosition: "No vendor response submitted yet.",
      keyTimelinePoints: ["Scheduled 10 Dec 2026"],
      missingEvidence: ["Vendor attendance confirmation"],
      recommendedOutcome: "request_more_evidence",
      rationale: "Awaiting vendor response before releasing or refunding protected payment.",
      draftResolutionNote: "Requesting vendor response within 24 hours.",
    });
    expect(parsed.recommendedOutcome).toBe("request_more_evidence");
  });

  it("validates AdminModerationTriageSchema", () => {
    const prompt = adminModerationTriagePrompt({
      kind: "review",
      body: "WhatsApp me on 07700900123 for cheaper deals",
      rating: 5,
    });
    expect(prompt).not.toContain("07700900123");

    const parsed = AdminModerationTriageSchema.parse({
      riskLevel: "high",
      recommendedAction: "hide_or_reject",
      flags: ["off_platform_contact"],
      explanation: "Contains phone/WhatsApp solicitation.",
      draftReason: "Removed due to off-platform contact details.",
    });
    expect(parsed.riskLevel).toBe("high");
  });
});
