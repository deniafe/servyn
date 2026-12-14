import { describe, expect, it } from "vitest";
import {
  VendorChatReplySuggestionsSchema,
  vendorChatReplyPrompt,
} from "./chat-reply-suggestions";
import {
  VendorReviewReplyDraftSchema,
  vendorReviewReplyPrompt,
} from "./review-reply-draft";
import {
  VendorProfileCoachSchema,
  vendorProfileCoachPrompt,
} from "./profile-coach";

describe("Vendor AI prompt builders & schemas", () => {
  it("sanitizes chat messages and validates VendorChatReplySuggestionsSchema", () => {
    const prompt = vendorChatReplyPrompt({
      kind: "order",
      recentMessages: [
        {
          senderRole: "customer",
          body: "Can you deliver to M14 5TP? Email me at a@b.com or 07700900123",
        },
      ],
    });
    expect(prompt).not.toContain("a@b.com");
    expect(prompt).not.toContain("07700900123");
    expect(prompt).not.toContain("M14 5TP");

    const parsed = VendorChatReplySuggestionsSchema.parse({
      suggestions: [
        {
          label: "Confirm dispatch",
          tone: "warm",
          body: "Thanks for your order! We are preparing your items for dispatch today.",
        },
      ],
    });
    expect(parsed.suggestions).toHaveLength(1);
  });

  it("sanitizes review text and validates VendorReviewReplyDraftSchema", () => {
    const prompt = vendorReviewReplyPrompt({
      rating: 5,
      tone: "warm",
      businessName: "Crown Braids",
      reviewBody: "Loved it! Contact jane@example.com",
    });
    expect(prompt).not.toContain("jane@example.com");

    const parsed = VendorReviewReplyDraftSchema.parse({
      draftReply: "Thank you so much for your kind words! We look forward to welcoming you back.",
      keyPointsAddressed: ["Thanked customer for 5-star feedback"],
    });
    expect(parsed.draftReply.length).toBeGreaterThan(10);
  });

  it("validates VendorProfileCoachSchema and builds prompt", () => {
    const prompt = vendorProfileCoachPrompt({
      role: "vendor",
      businessName: "Crown Braids",
      hasDescription: false,
      hasProfileImage: true,
      verificationStatus: "unverified",
      hasStripeConnect: false,
      activeListingsCount: 1,
      draftListingsCount: 0,
      minPriceMinor: 6500,
      maxPriceMinor: 6500,
      avgPriceMinor: 6500,
    });
    expect(prompt).toContain("activeListingsCount");

    const parsed = VendorProfileCoachSchema.parse({
      score: 55,
      headline: "Complete your profile & payout setup to unlock bookings",
      summary: "Adding a bio and connecting Stripe payouts will boost customer trust.",
      recommendations: [
        {
          priority: "high",
          category: "trust",
          title: "Connect payouts",
          action: "Finish Stripe Connect onboarding to receive protected payments.",
          href: "/vendor/connect",
        },
      ],
    });
    expect(parsed.score).toBe(55);

    const evilHref = VendorProfileCoachSchema.safeParse({
      score: 55,
      headline: "Test",
      summary: "Test summary",
      recommendations: [
        {
          priority: "high",
          category: "trust",
          title: "Evil link",
          action: "Should be rejected.",
          href: "//evil.com",
        },
      ],
    });
    expect(evilHref.success).toBe(false);
  });
});
