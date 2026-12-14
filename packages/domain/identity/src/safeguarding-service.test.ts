import { describe, it, expect, vi, beforeEach } from "vitest";
import type { DbExecutor } from "@servyn/db";
import { asBookingId, asSafeguardingReportId, asUserId } from "@servyn/core";

vi.mock("server-only", () => ({}));

const mockInsertSafeguardingReport = vi.fn();
const mockFindSafeguardingReportsByBookingId = vi.fn();
const mockFindAllSafeguardingReports = vi.fn();
const mockUpdateSafeguardingReportState = vi.fn();

vi.mock("./repository", () => ({
  createIdentityRepository: () => ({
    insertSafeguardingReport: mockInsertSafeguardingReport,
    findSafeguardingReportsByBookingId: mockFindSafeguardingReportsByBookingId,
    findAllSafeguardingReports: mockFindAllSafeguardingReports,
    updateSafeguardingReportState: mockUpdateSafeguardingReportState,
  }),
}));

import { createSafeguardingService } from "./safeguarding-service";

const dummyDb = {} as DbExecutor;

describe("createSafeguardingService", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("submitReport inserts with state 'open' and maps row to SafeguardingReportDto", async () => {
    const createdAt = new Date("2026-06-01T10:00:00.000Z");
    mockInsertSafeguardingReport.mockResolvedValue({
      id: asSafeguardingReportId("sg_01"),
      bookingId: asBookingId("bk_abc"),
      reporterId: asUserId("usr_xyz"),
      description: "A concern was raised about the provider.",
      state: "open",
      createdAt,
    });

    const service = createSafeguardingService(dummyDb);
    const result = await service.submitReport({
      bookingId: "bk_abc",
      description: "A concern was raised about the provider.",
      reporterId: "usr_xyz",
    });

    expect(mockInsertSafeguardingReport).toHaveBeenCalledWith({
      bookingId: "bk_abc",
      reporterId: "usr_xyz",
      description: "A concern was raised about the provider.",
      state: "open",
    });
    expect(result).toEqual({
      id: "sg_01",
      bookingId: "bk_abc",
      reporterId: "usr_xyz",
      description: "A concern was raised about the provider.",
      state: "open",
      createdAt: "2026-06-01T10:00:00.000Z",
    });
  });

  it("getReportsByBookingId queries with branded BookingId and maps DTOs", async () => {
    const createdAt = new Date("2026-06-02T12:00:00.000Z");
    mockFindSafeguardingReportsByBookingId.mockResolvedValue([
      {
        id: asSafeguardingReportId("sg_02"),
        bookingId: asBookingId("bk_02"),
        reporterId: asUserId("usr_02"),
        description: "Follow-up concern.",
        state: "under_review",
        createdAt,
      },
    ]);

    const service = createSafeguardingService(dummyDb);
    const results = await service.getReportsByBookingId("bk_02");

    expect(mockFindSafeguardingReportsByBookingId).toHaveBeenCalledWith(asBookingId("bk_02"));
    expect(results).toEqual([
      {
        id: "sg_02",
        bookingId: "bk_02",
        reporterId: "usr_02",
        description: "Follow-up concern.",
        state: "under_review",
        createdAt: "2026-06-02T12:00:00.000Z",
      },
    ]);
  });

  it("listForAdmin forwards optional state filter and maps DTOs", async () => {
    const createdAt = new Date("2026-06-03T09:30:00.000Z");
    mockFindAllSafeguardingReports.mockResolvedValue([
      {
        id: asSafeguardingReportId("sg_03"),
        bookingId: asBookingId("bk_03"),
        reporterId: asUserId("usr_03"),
        description: "Open safeguarding report.",
        state: "open",
        createdAt,
      },
    ]);

    const service = createSafeguardingService(dummyDb);
    const filtered = await service.listForAdmin({ state: "open" });

    expect(mockFindAllSafeguardingReports).toHaveBeenCalledWith({ state: "open" });
    expect(filtered).toHaveLength(1);
    expect(filtered[0]?.state).toBe("open");

    mockFindAllSafeguardingReports.mockResolvedValue([]);
    await service.listForAdmin();
    expect(mockFindAllSafeguardingReports).toHaveBeenCalledWith(undefined);
  });

  it("updateReportState updates only state (append-only) and returns mapped DTO", async () => {
    const createdAt = new Date("2026-06-04T15:00:00.000Z");
    mockUpdateSafeguardingReportState.mockResolvedValue({
      id: asSafeguardingReportId("sg_04"),
      bookingId: asBookingId("bk_04"),
      reporterId: asUserId("usr_04"),
      description: "Original immutable description.",
      state: "resolved",
      createdAt,
    });

    const service = createSafeguardingService(dummyDb);
    const result = await service.updateReportState("sg_04", "resolved");

    expect(mockUpdateSafeguardingReportState).toHaveBeenCalledWith(
      asSafeguardingReportId("sg_04"),
      "resolved",
    );
    expect(result).toEqual({
      id: "sg_04",
      bookingId: "bk_04",
      reporterId: "usr_04",
      description: "Original immutable description.",
      state: "resolved",
      createdAt: "2026-06-04T15:00:00.000Z",
    });
  });
});
