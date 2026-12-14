import "server-only";
import { NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { buildReconciliationSummary, createAdminRepository } from "@servyn/domain-admin";
import { createLogger } from "@servyn/observability";
import { requireAdminApi } from "@/lib/admin-auth";

const logger = createLogger({ service: "web", module: "api.admin.reconciliation" });

/**
 * GET /api/v1/admin/reconciliation
 *
 * Returns the current reconciliation snapshot: stuck/errored payments,
 * failed/stuck Stripe webhook events, and unresolved disputes past the 48h SLA.
 * Used by the admin payments page refresh control and operational monitoring.
 */
export async function GET(): Promise<NextResponse> {
  const gate = await requireAdminApi("admin.payments.read");
  if (!gate.ok) return gate.response;

  try {
    const repo = createAdminRepository(getDb());

    const [stuckPayments, failedWebhooks, breachedDisputes] = await Promise.all([
      repo.findStuckPaymentsForReconciliation(),
      repo.findFailedWebhookEventsForReconciliation(60, "stripe"),
      repo.findBreachedDisputesForReconciliation(48),
    ]);

    const summary = buildReconciliationSummary({
      stuckPayments,
      failedWebhooks,
      breachedDisputes,
    });

    logger.info("admin_reconciliation_snapshot", { ...summary });

    return NextResponse.json({
      ok: true,
      data: {
        ...summary,
        stuckPayments: stuckPayments.map((p) => ({
          id: p.id,
          state: p.state,
          amountMinor: p.amountMinor,
          vendorName: p.vendorName,
          createdAt: p.createdAt.toISOString(),
          stripePaymentIntentId: p.stripePaymentIntentId,
        })),
        failedWebhooks: failedWebhooks.map((ev) => ({
          id: ev.id,
          eventId: ev.eventId,
          type: ev.type,
          state: ev.state,
          createdAt: ev.createdAt.toISOString(),
        })),
        breachedDisputes: breachedDisputes.map((d) => ({
          id: d.id,
          bookingId: d.bookingId,
          state: d.state,
          openedAt: d.openedAt instanceof Date ? d.openedAt.toISOString() : d.openedAt,
        })),
      },
    });
  } catch (err) {
    logger.error("GET /api/v1/admin/reconciliation failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "INTERNAL_ERROR",
          message: "Unable to load reconciliation status. Please try again.",
        },
      },
      { status: 500 },
    );
  }
}
