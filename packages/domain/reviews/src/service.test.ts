import { describe, it, expect, vi, beforeEach } from "vitest";
import type { DbExecutor } from "@servyn/db";
import { AppError } from "@servyn/core";
import { softModerationFilter } from "./moderation";
import { ReviewModerationStateSchema, RatingSchema } from "./schema";
import { mapReview } from "./repository";
import { createReviewsService } from "./service";

const { mockWithTransaction, mockTx } = vi.hoisted(() => {
  const tx = {
    execute: vi.fn(),
    select: vi.fn(),
    insert: vi.fn(),
    update: vi.fn(),
  };
  return {
    mockTx: tx,
    mockWithTransaction: vi.fn(async (fn: (txArg: unknown) => Promise<unknown>) => fn(tx)),
  };
});

vi.mock("@servyn/db", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@servyn/db")>();
  return {
    ...actual,
    withTransaction: mockWithTransaction,
  };
});

// Unit tests for the reviews service guard logic and schema parsing.
// Full integration tests (submitReview hitting Neon) are out of scope for
// the unit test suite — the DB integration tests cover the repository.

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
  it("maps booking-scoped row with vendor reply", () => {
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
      vendorReply: "Thank you!",
      vendorRepliedAt: now,
      createdAt: now,
      updatedAt: now,
    });
    expect(mapped.bookingId).toBe("01J00000000000000000000002");
    expect(mapped.orderId).toBeNull();
    expect(mapped.moderationState).toBe("published");
    expect(mapped.vendorReply).toBe("Thank you!");
    expect(mapped.vendorRepliedAt).toEqual(now);
  });

  it("maps row without vendor reply", () => {
    const now = new Date();
    const mapped = mapReview({
      id: "01J00000000000000000000001",
      bookingId: "01J00000000000000000000002",
      orderId: null,
      customerId: "01J00000000000000000000003",
      vendorId: "01J00000000000000000000004",
      rating: 3,
      body: null,
      moderationState: "pending" as const,
      vendorReply: null,
      vendorRepliedAt: null,
      createdAt: now,
      updatedAt: now,
    });
    expect(mapped.vendorReply).toBeNull();
    expect(mapped.vendorRepliedAt).toBeNull();
  });

  it("maps order-scoped row (U27)", () => {
    const now = new Date();
    const mapped = mapReview({
      id: "01J00000000000000000000001",
      bookingId: null,
      orderId: "01J00000000000000000000005",
      customerId: "01J00000000000000000000003",
      vendorId: "01J00000000000000000000004",
      rating: 4,
      body: "Great product",
      moderationState: "published" as const,
      vendorReply: null,
      vendorRepliedAt: null,
      createdAt: now,
      updatedAt: now,
    });
    expect(mapped.bookingId).toBeNull();
    expect(mapped.orderId).toBe("01J00000000000000000000005");
    expect(mapped.rating).toBe(4);
  });
});

describe("submitReview guard logic (pure)", () => {
  it("auto-publishes clean body text", () => {
    expect(softModerationFilter("Really loved the service, very punctual!")).toBe(false);
  });

  it("holds PII-containing body", () => {
    expect(softModerationFilter("Call me on 07711 123456 to rebook")).toBe(true);
  });

  it("holds profanity-containing body", () => {
    expect(softModerationFilter("This was absolute shit")).toBe(true);
  });
});

describe("createReviewsService.submitOrderReview (U27)", () => {
  const now = new Date("2026-12-13T00:00:00.000Z");
  const baseRow = {
    id: "01J00000000000000000000001",
    bookingId: null,
    orderId: "01J00000000000000000000005",
    customerId: "01J00000000000000000000003",
    vendorId: "01J00000000000000000000004",
    rating: 5,
    body: "Fast dispatch, lovely packaging.",
    moderationState: "published" as "pending" | "published" | "hidden",
    vendorReply: null,
    vendorRepliedAt: null,
    createdAt: now,
    updatedAt: now,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockTx.execute.mockResolvedValue([]);
  });

  function setupTx(existingRow: typeof baseRow | null, insertedRow: typeof baseRow) {
    let selectCall = 0;
    mockTx.select.mockImplementation(() => {
      selectCall += 1;
      if (selectCall === 1) {
        // findReviewByOrderId: .from().where().limit()
        return {
          from: () => ({
            where: () => ({
              limit: vi.fn().mockResolvedValue(existingRow ? [existingRow] : []),
            }),
          }),
        };
      }
      // recomputeVendorRating: .from().where()
      return {
        from: () => ({
          where: vi.fn().mockResolvedValue([{ avgRating: 500, count: 1 }]),
        }),
      };
    });

    mockTx.insert.mockReturnValue({
      values: () => ({
        returning: vi.fn().mockResolvedValue([insertedRow]),
      }),
    });

    mockTx.update.mockReturnValue({
      set: () => ({
        where: vi.fn().mockResolvedValue(undefined),
      }),
    });
  }

  it("inserts a published review and recomputes vendor rating when clean", async () => {
    setupTx(null, baseRow);
    const service = createReviewsService(mockTx as unknown as DbExecutor);

    const result = await service.submitOrderReview({
      orderId: "01J00000000000000000000005",
      customerId: "01J00000000000000000000003",
      vendorId: "01J00000000000000000000004",
      rating: 5,
      body: "Fast dispatch, lovely packaging.",
    });

    expect(result.moderationState).toBe("published");
    expect(result.orderId).toBe("01J00000000000000000000005");
    expect(mockTx.execute).toHaveBeenCalledTimes(1);
    expect(mockTx.update).toHaveBeenCalledTimes(1);
  });

  it("holds review as pending and skips rating recompute when flagged by soft moderation", async () => {
    setupTx(null, {
      ...baseRow,
      body: "Call me on 07700 900000",
      moderationState: "pending",
    });
    const service = createReviewsService(mockTx as unknown as DbExecutor);

    const result = await service.submitOrderReview({
      orderId: "01J00000000000000000000005",
      customerId: "01J00000000000000000000003",
      vendorId: "01J00000000000000000000004",
      rating: 4,
      body: "Call me on 07700 900000",
    });

    expect(result.moderationState).toBe("pending");
    expect(mockTx.update).not.toHaveBeenCalled();
  });

  it("throws 409 CONFLICT when a review already exists for the order", async () => {
    setupTx(baseRow, baseRow);
    const service = createReviewsService(mockTx as unknown as DbExecutor);

    await expect(
      service.submitOrderReview({
        orderId: "01J00000000000000000000005",
        customerId: "01J00000000000000000000003",
        vendorId: "01J00000000000000000000004",
        rating: 5,
        body: "Duplicate attempt",
      }),
    ).rejects.toMatchObject({
      code: "CONFLICT",
      httpStatus: 409,
    } satisfies Partial<AppError>);
    expect(mockTx.insert).not.toHaveBeenCalled();
  });
});
