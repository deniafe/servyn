import "server-only";
import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod/v4";
import { getDb, payments, auditLog, liveInvoices } from "@servyn/db";
import { eq } from "@servyn/db";
import { transitionPayment, type PaymentState } from "@servyn/domain-payments";
import { createLogger } from "@servyn/observability";
import { requireAdminApi } from "@/lib/admin-auth";
import { getStripeClient } from "@/lib/stripe";
import { newUlid } from "@servyn/core";

const logger = createLogger({ service: "web", module: "api.admin.payments.manual-refund" });

const BodySchema = z.object({
  refundMinor: z.number().int().min(1),
  reason: z.string().min(1),
});

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const gate = await requireAdminApi("admin.payments.manage");
  if (!gate.ok) return gate.response;
  const { session } = gate;

  const { id } = await params;
  const parsed = BodySchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: { code: "BAD_REQUEST", message: "refundMinor and reason are required" } },
      { status: 400 },
    );
  }

  const { refundMinor, reason } = parsed.data;
  const actorId = session.identity.user.id;
  const db = getDb();

  try {
    const [payment] = await db
      .select({
        id: payments.id,
        state: payments.state,
        amountMinor: payments.amountMinor,
        stripePaymentIntentId: payments.stripePaymentIntentId,
      })
      .from(payments)
      .where(eq(payments.id, id))
      .limit(1);

    if (!payment) {
      const [inv] = await db
        .select({
          id: liveInvoices.id,
          refId: liveInvoices.refId,
          status: liveInvoices.status,
          totalMinor: liveInvoices.totalMinor,
          stripeSessionId: liveInvoices.stripeSessionId,
        })
        .from(liveInvoices)
        .where(eq(liveInvoices.id, id))
        .limit(1);

      if (!inv) {
        return NextResponse.json(
          { ok: false, error: { code: "NOT_FOUND", message: "Payment not found" } },
          { status: 404 },
        );
      }

      if (refundMinor > inv.totalMinor) {
        return NextResponse.json(
          { ok: false, error: { code: "BAD_REQUEST", message: "Refund exceeds original amount" } },
          { status: 400 },
        );
      }

      if (inv.status !== "paid_held" && inv.status !== "delivered" && inv.status !== "disputed") {
        return NextResponse.json(
          {
            ok: false,
            error: {
              code: "INVALID_STATE",
              message: `Cannot refund invoice payment in state '${inv.status}'`,
            },
          },
          { status: 422 },
        );
      }

      if (process.env["STRIPE_SECRET_KEY"] && inv.stripeSessionId?.startsWith("pi_")) {
        await getStripeClient().refunds.create(
          {
            payment_intent: inv.stripeSessionId,
            amount: refundMinor,
            metadata: { invoiceId: inv.id, refId: inv.refId, actorId, reason: "admin_manual_refund" },
          },
          { idempotencyKey: `admin-manual-refund-${inv.id}-${refundMinor}` },
        );
      }

      await db.transaction(async (tx) => {
        await tx
          .update(liveInvoices)
          .set({
            status: "refunded",
            disputed: false,
            autoReleaseAt: null,
          })
          .where(eq(liveInvoices.id, inv.id));

        await tx.insert(auditLog).values({
          id: newUlid(),
          actorId,
          action: "payment.manual_refund",
          resourceType: "live_invoice",
          resourceId: inv.id,
          metadata: { refundMinor, reason, refId: inv.refId },
          at: Date.now(),
        });
      });

      logger.info("admin_live_invoice_manual_refund", {
        invoiceId: inv.id,
        refId: inv.refId,
        refundMinor,
        actorId,
      });

      return NextResponse.json({ ok: true, data: { paymentId: inv.id, state: "refunded" } });
    }

    if (refundMinor > payment.amountMinor) {
      return NextResponse.json(
        { ok: false, error: { code: "BAD_REQUEST", message: "Refund exceeds original amount" } },
        { status: 400 },
      );
    }

    const currentState = payment.state as PaymentState;
    if (
      currentState !== "held" &&
      currentState !== "releasable" &&
      currentState !== "disputed" &&
      currentState !== "under_review"
    ) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "INVALID_STATE",
            message: `Cannot refund payment in state '${payment.state}'`,
          },
        },
        { status: 422 },
      );
    }

    const eventType =
      currentState === "disputed" || currentState === "under_review"
        ? "dispute_resolved_refund"
        : "refund_initiated";
    const pendingState = transitionPayment(currentState, { type: eventType });

    await db.transaction(async (tx) => {
      await tx
        .update(payments)
        .set({ state: pendingState, updatedAt: new Date() })
        .where(eq(payments.id, id));

      await tx.insert(auditLog).values({
        id: newUlid(),
        actorId,
        action: "payment.manual_refund",
        resourceType: "payment",
        resourceId: id,
        metadata: { refundMinor, reason },
        at: Date.now(),
      });
    });

    if (process.env["STRIPE_SECRET_KEY"] && payment.stripePaymentIntentId) {
      await getStripeClient().refunds.create(
        {
          payment_intent: payment.stripePaymentIntentId,
          amount: refundMinor,
          metadata: { paymentId: id, actorId, reason: "admin_manual_refund" },
        },
        { idempotencyKey: `admin-manual-refund-${id}-${refundMinor}` },
      );
    }

    const refundedState = transitionPayment(pendingState, { type: "refund_completed" });
    await db
      .update(payments)
      .set({ state: refundedState, updatedAt: new Date() })
      .where(eq(payments.id, id));

    return NextResponse.json({ ok: true });
  } catch (err) {
    logger.error("POST /api/v1/admin/payments/[id]/manual-refund failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Failed to refund payment" } },
      { status: 500 },
    );
  }
}
