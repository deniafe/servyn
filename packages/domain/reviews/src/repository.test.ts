import { describe, it, expect, vi } from "vitest";
import type { DbExecutor } from "@servyn/db";
import { asProductId } from "@servyn/core";
import { ReviewModerationStateSchema, RatingSchema } from "./schema";
import { mapReview, createReviewsRepository } from "./repository";

describe("ReviewModerationStateSchema", () => {
  it("accepts pending, published, hidden", () => {
    for (const s of ["pending", "published", "hidden"] as const) {
      expect(ReviewModerationStateSchema.parse(s)).toBe(s);
    }
  });
  it("rejects unknown state", () => {
    expect(() => ReviewModerationStateSchema.parse("rejected")).toThrow();
    expect(() => ReviewModerationStateSchema.parse("approved")).toThrow();
  });
});

describe("RatingSchema", () => {
  it("accepts 1–5", () => {
    for (const r of [1, 2, 3, 4, 5]) {
      expect(RatingSchema.parse(r)).toBe(r);
    }
  });
  it("rejects 0", () => {
    expect(() => RatingSchema.parse(0)).toThrow();
  });
  it("rejects 6", () => {
    expect(() => RatingSchema.parse(6)).toThrow();
  });
});

describe("mapReview", () => {
  it("maps booking-scoped and order-scoped rows with branded IDs", () => {
    const now = new Date();
    const mapped = mapReview({
      id: "01J00000000000000000000001",
      bookingId: "01J00000000000000000000002",
      orderId: null,
      customerId: "01J00000000000000000000003",
      vendorId: "01J00000000000000000000004",
      rating: 5,
      body: "Great service",
      moderationState: "published" as const,
      vendorReply: null,
      vendorRepliedAt: null,
      createdAt: now,
      updatedAt: now,
    });
    expect(mapped.bookingId).toBe("01J00000000000000000000002");
    expect(mapped.orderId).toBeNull();
    expect(mapped.moderationState).toBe("published");
  });

  it("maps order-scoped row (U27) with orderId and no bookingId", () => {
    const now = new Date();
    const mapped = mapReview({
      id: "01J00000000000000000000001",
      bookingId: null,
      orderId: "01J00000000000000000000005",
      customerId: "01J00000000000000000000003",
      vendorId: "01J00000000000000000000004",
      rating: 4,
      body: "Great product, quick delivery",
      moderationState: "published" as const,
      vendorReply: null,
      vendorRepliedAt: null,
      createdAt: now,
      updatedAt: now,
    });
    expect(mapped.bookingId).toBeNull();
    expect(mapped.orderId).toBe("01J00000000000000000000005");
    expect(mapped.rating).toBe(4);
    expect(mapped.body).toBe("Great product, quick delivery");
  });
});

describe("createReviewsRepository product queries (U27)", () => {
  it("findPublishedReviewsByProductId maps rows and caps limit at 100", async () => {
    const now = new Date("2026-12-13T00:00:00.000Z");
    const row = {
      id: "01J00000000000000000000001",
      bookingId: null,
      orderId: "01J00000000000000000000005",
      customerId: "01J00000000000000000000003",
      vendorId: "01J00000000000000000000004",
      rating: 5,
      body: "Excellent",
      moderationState: "published" as const,
      vendorReply: null,
      vendorRepliedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    const limitFn = vi.fn().mockResolvedValue([row]);
    const mockExecutor = {
      select: () => ({
        from: () => ({
          where: () => ({
            orderBy: () => ({
              limit: limitFn,
            }),
          }),
        }),
      }),
    } as unknown as DbExecutor;

    const repo = createReviewsRepository(mockExecutor);
    const result = await repo.findPublishedReviewsByProductId(asProductId("prod_1"), {
      cursor: "2026-12-13T10:00:00.000Z",
      limit: 250,
    });

    expect(limitFn).toHaveBeenCalledWith(100);
    expect(result).toHaveLength(1);
    expect(result[0]?.orderId).toBe("01J00000000000000000000005");
  });

  it("getProductReviewStats parses aggregate count and average", async () => {
    const mockExecutor = {
      select: () => ({
        from: () => ({
          where: vi.fn().mockResolvedValue([{ count: "12", avg: "4.75" }]),
        }),
      }),
    } as unknown as DbExecutor;

    const repo = createReviewsRepository(mockExecutor);
    const stats = await repo.getProductReviewStats(asProductId("prod_1"));

    expect(stats).toEqual({ reviewCount: 12, avgRating: 4.75 });
  });
});
