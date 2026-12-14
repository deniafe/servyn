import { describe, it, expect } from "vitest";
import {
  SubmitReviewSchema,
  SubmitOrderReviewSchema,
  VendorReplySchema,
  ReportReviewSchema,
  ReviewListItemSchema,
  ProductReviewListItemSchema,
  ProductReviewListResponseSchema,
  AdminModerationPatchSchema,
} from "./review.js";

describe("SubmitReviewSchema", () => {
  it("accepts valid input", () => {
    const result = SubmitReviewSchema.safeParse({
      bookingId: "01J00000000000000000000001",
      rating: 5,
      body: "Great service",
    });
    expect(result.success).toBe(true);
  });
  it("accepts missing body (optional)", () => {
    const result = SubmitReviewSchema.safeParse({
      bookingId: "01J00000000000000000000001",
      rating: 3,
    });
    expect(result.success).toBe(true);
  });
  it("rejects rating 0", () => {
    expect(
      SubmitReviewSchema.safeParse({ bookingId: "x", rating: 0 }).success,
    ).toBe(false);
  });
  it("rejects rating 6", () => {
    expect(
      SubmitReviewSchema.safeParse({ bookingId: "x", rating: 6 }).success,
    ).toBe(false);
  });
  it("rejects body > 2000 chars", () => {
    expect(
      SubmitReviewSchema.safeParse({
        bookingId: "x",
        rating: 5,
        body: "a".repeat(2001),
      }).success,
    ).toBe(false);
  });
  it("accepts body exactly 2000 chars", () => {
    expect(
      SubmitReviewSchema.safeParse({
        bookingId: "x",
        rating: 5,
        body: "a".repeat(2000),
      }).success,
    ).toBe(true);
  });
});

describe("VendorReplySchema", () => {
  it("accepts valid reply", () => {
    expect(VendorReplySchema.safeParse({ reply: "Thank you!" }).success).toBe(true);
  });
  it("rejects empty reply", () => {
    expect(VendorReplySchema.safeParse({ reply: "   " }).success).toBe(false);
  });
  it("rejects reply > 1000 chars", () => {
    expect(
      VendorReplySchema.safeParse({ reply: "a".repeat(1001) }).success,
    ).toBe(false);
  });
});

describe("ReportReviewSchema", () => {
  it("accepts valid reasons", () => {
    for (const reason of ["fake", "offensive", "spam", "irrelevant", "other"] as const) {
      expect(ReportReviewSchema.safeParse({ reason }).success).toBe(true);
    }
  });
  it("rejects unknown reason", () => {
    expect(
      ReportReviewSchema.safeParse({ reason: "harassment" }).success,
    ).toBe(false);
  });
  it("accepts optional description", () => {
    expect(
      ReportReviewSchema.safeParse({ reason: "fake", description: "This never happened" }).success,
    ).toBe(true);
  });
  it("rejects description > 500 chars", () => {
    expect(
      ReportReviewSchema.safeParse({
        reason: "fake",
        description: "a".repeat(501),
      }).success,
    ).toBe(false);
  });
});

describe("ReviewListItemSchema", () => {
  it("accepts full item", () => {
    expect(
      ReviewListItemSchema.safeParse({
        id: "01J00000000000000000000001",
        bookingId: "01J00000000000000000000002",
        rating: 4,
        body: "Good",
        moderationState: "published",
        createdAt: "2026-11-21T12:00:00.000Z",
        customerName: "Amara T.",
        vendorReply: null,
        vendorRepliedAt: null,
      }).success,
    ).toBe(true);
  });
  it("rejects unknown moderation state", () => {
    expect(
      ReviewListItemSchema.safeParse({
        id: "x",
        bookingId: null,
        rating: 3,
        body: null,
        moderationState: "rejected",
        createdAt: "2026-11-21T12:00:00.000Z",
        customerName: "A.",
        vendorReply: null,
        vendorRepliedAt: null,
      }).success,
    ).toBe(false);
  });
});

describe("AdminModerationPatchSchema", () => {
  it("accepts published and hidden", () => {
    expect(AdminModerationPatchSchema.safeParse({ state: "published" }).success).toBe(true);
    expect(AdminModerationPatchSchema.safeParse({ state: "hidden" }).success).toBe(true);
  });
  it("rejects pending (admin can only publish or hide)", () => {
    expect(AdminModerationPatchSchema.safeParse({ state: "pending" }).success).toBe(false);
  });
});

describe("SubmitOrderReviewSchema (U27)", () => {
  it("accepts valid order review input", () => {
    expect(
      SubmitOrderReviewSchema.safeParse({
        orderId: "01J00000000000000000000005",
        rating: 5,
        body: "Arrived fresh and well packed",
      }).success,
    ).toBe(true);
  });

  it("accepts rating-only order review (optional body)", () => {
    expect(
      SubmitOrderReviewSchema.safeParse({
        orderId: "01J00000000000000000000005",
        rating: 4,
      }).success,
    ).toBe(true);
  });

  it("rejects empty orderId or out-of-range rating", () => {
    expect(SubmitOrderReviewSchema.safeParse({ orderId: "", rating: 5 }).success).toBe(false);
    expect(SubmitOrderReviewSchema.safeParse({ orderId: "ord-1", rating: 0 }).success).toBe(false);
    expect(SubmitOrderReviewSchema.safeParse({ orderId: "ord-1", rating: 6 }).success).toBe(false);
  });
});

describe("ProductReviewListItemSchema & ProductReviewListResponseSchema (U27)", () => {
  const validItem = {
    id: "01J00000000000000000000001",
    orderId: "01J00000000000000000000005",
    rating: 5,
    body: "Lovely quality",
    moderationState: "published" as const,
    createdAt: "2026-12-13T00:00:00.000Z",
    customerName: "Amara T.",
    vendorReply: null,
    vendorRepliedAt: null,
  };

  it("accepts a valid product review list item and paginated response", () => {
    expect(ProductReviewListItemSchema.safeParse(validItem).success).toBe(true);
    expect(
      ProductReviewListResponseSchema.safeParse({
        items: [validItem],
        nextCursor: "2026-12-13T00:00:00.000Z",
      }).success,
    ).toBe(true);
  });

  it("rejects invalid moderationState", () => {
    expect(
      ProductReviewListItemSchema.safeParse({ ...validItem, moderationState: "approved" }).success,
    ).toBe(false);
  });
});
