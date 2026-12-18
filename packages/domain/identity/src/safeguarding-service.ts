import "server-only";
import type { DbExecutor } from "@servyn/db";
import { asSafeguardingReportId, asBookingId } from "@servyn/core";
import type { SafeguardingReportDto } from "@servyn/shared";
import { createIdentityRepository } from "./repository";

// ── Safeguarding service ──────────────────────────────────────────────────────
//
// All writes to safeguarding_reports are append-only.
// The description is immutable after creation; only the state column
// transitions are permitted (and only by admin).
//
// GDPR: Extended retention — safeguarding records are excluded from the standard
// chat/data purge schedule. Do NOT include them in routine erasure jobs.
// See U32 for the full retention-rule implementation.

function mapToDto(report: {
  id: { toString(): string };
  bookingId: { toString(): string } | null;
  reporterId: { toString(): string };
  description: string;
  state: "open" | "under_review" | "resolved" | "closed";
  createdAt: Date;
}): SafeguardingReportDto {
  return {
    id: report.id.toString(),
    bookingId: report.bookingId ? report.bookingId.toString() : null,
    reporterId: report.reporterId.toString(),
    description: report.description,
    state: report.state,
    createdAt: report.createdAt.toISOString(),
  };
}

export function createSafeguardingService(executor: DbExecutor) {
  const repo = createIdentityRepository(executor);

  return {
    /**
     * Submit a new safeguarding incident report (append-only insert).
     * Caller is responsible for emitting the notification/send event after this returns.
     */
    async submitReport(input: {
      bookingId?: string | null;
      description: string;
      reporterId: string;
    }): Promise<SafeguardingReportDto> {
      const report = await repo.insertSafeguardingReport({
        bookingId: input.bookingId ?? null,
        reporterId: input.reporterId,
        description: input.description,
        state: "open",
      });
      return mapToDto(report);
    },

    /**
     * Retrieve all safeguarding reports for a given booking.
     */
    async getReportsByBookingId(bookingId: string): Promise<SafeguardingReportDto[]> {
      const reports = await repo.findSafeguardingReportsByBookingId(asBookingId(bookingId));
      return reports.map(mapToDto);
    },

    /**
     * Admin: list all safeguarding reports with an optional state filter.
     */
    async listForAdmin(filter?: {
      state?: "open" | "under_review" | "resolved" | "closed";
    }): Promise<SafeguardingReportDto[]> {
      const reports = await repo.findAllSafeguardingReports(filter);
      return reports.map(mapToDto);
    },

    /**
     * Admin: transition a safeguarding report's state.
     * Only "under_review", "resolved", and "closed" are permitted targets.
     * "open" is the initial state set at creation and cannot be set here.
     */
    async updateReportState(
      id: string,
      state: "under_review" | "resolved" | "closed",
    ): Promise<SafeguardingReportDto> {
      const report = await repo.updateSafeguardingReportState(
        asSafeguardingReportId(id),
        state,
      );
      return mapToDto(report);
    },
  };
}

export type SafeguardingService = ReturnType<typeof createSafeguardingService>;
