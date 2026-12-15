import "server-only";
import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod/v4";
import { getDb, payments, bookings, orders, vendorProfiles, auditLog, liveInvoices } from "@servyn/db";
import { eq } from "@servyn/db";
import { transitionPayment, type PaymentState } from "@servyn/domain-payments";
import { createLogger } from "@servyn/observability";
import { requireAdminApi } from "@/lib/admin-auth";
import { createPaymentService } from "@/lib/payment-service";
import { resolveReleaseMode } from "@/lib/payments-mode";
import { getStripeClient } from "@/lib/stripe";
import { newUlid } from "@servyn/core";

const logger = createLogger({ service: "web", module: "api.admin.payments.manual-release" });

const BodySchema = z.object({
  note: z.string().min(1, "Audit note is required"),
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
      { ok: false, error: { code: "BAD_REQUEST", message: "note is required" } },
      { status: 400 },
    );
  }

  const { note } = parsed.data;
  const actorId = session.identity.user.id;
  const db = getDb();

  try {
    const [payment] = await db
      .select({
        id: payments.id,
        state: payments.state,
        bookingId: payments.bookingId,
        orderId: payments.orderId,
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

      if (inv.status !== "paid_held" && inv.status !== "delivered" && inv.status !== "disputed") {
        return NextResponse.json(
          {
            ok: false,
            error: {
              code: "INVALID_STATE",
              message: `Cannot release invoice payment in state '${inv.status}'`,
            },
          },
          { status: 422 },
        );
      }

      await db.transaction(async (tx) => {
        await tx
          .update(liveInvoices)
          .set({
            status: "released",
            releasedAt: new Date(),
            disputed: false,
            autoReleaseAt: null,
          })
          .where(eq(liveInvoices.id, inv.id));

        await tx.insert(auditLog).values({
          id: newUlid(),
          actorId,
          action: "payment.manual_release",
          resourceType: "live_invoice",
          resourceId: inv.id,
          metadata: { note, refId: inv.refId },
          at: Date.now(),
        });
      });

      logger.info("admin_live_invoice_manual_release", {
        invoiceId: inv.id,
        refId: inv.refId,
        actorId,
      });

      return NextResponse.json({ ok: true, data: { paymentId: inv.id, state: "released" } });
    }

    if (payment.state !== "held" && payment.state !== "releasable") {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "INVALID_STATE",
            message: `Cannot release payment in state '${payment.state}'`,
          },
        },
        { status: 422 },
      );
    }

    const mode = resolveReleaseMode();

    // If real Stripe release mode is active, resolve vendor Connect account BEFORE transitioning
    let vendorStripeAccountId: string | null = null;
    if (mode === "real") {
      if (payment.bookingId) {
        const [row] = await db
          .select({ stripeAccountId: vendorProfiles.stripeAccountId })
          .from(bookings)
          .innerJoin(vendorProfiles, eq(bookings.vendorId, vendorProfiles.id))
          .where(eq(bookings.id, payment.bookingId))
          .limit(1);
        vendorStripeAccountId = row?.stripeAccountId ?? null;
      } else if (payment.orderId) {
        const [row] = await db
          .select({ stripeAccountId: vendorProfiles.stripeAccountId })
          .from(orders)
          .innerJoin(vendorProfiles, eq(orders.sellerId, vendorProfiles.userId))
          .where(eq(orders.id, payment.orderId))
          .limit(1);
        vendorStripeAccountId = row?.stripeAccountId ?? null;
      }

      if (!vendorStripeAccountId) {
        return NextResponse.json(
          {
            ok: false,
            error: {
              code: "STRIPE_ACCOUNT_MISSING",
              message: "Vendor does not have a connected Stripe account.",
            },
          },
          { status: 422 },
        );
      }
    }

    // Step 1: held -> releasable via FSM (if currently held)
    let currentState = payment.state as PaymentState;
    if (currentState === "held") {
      currentState = transitionPayment(currentState, { type: "release_requested" });
      await db
        .update(payments)
        .set({
          state: currentState,
          releasableAt: new Date(),
          releaseBasis: "completion_confirm",
          updatedAt: new Date(),
        })
        .where(eq(payments.id, id));
    }

    // Step 2: execute Stripe transfer if in real mode, then releasable -> released via FSM
    if (mode === "real" && vendorStripeAccountId) {
      await createPaymentService(getStripeClient(), db).transferToVendor(
        id,
        vendorStripeAccountId,
        `admin-manual-release-${id}`,
        "completion_confirm",
      );
    } else {
      const releasedState = transitionPayment(currentState, { type: "transfer_completed" });
      await db
        .update(payments)
        .set({
          state: releasedState,
          releasedAt: new Date(),
          releaseBasis: "completion_confirm",
          updatedAt: new Date(),
        })
        .where(eq(payments.id, id));
    }

    await db.insert(auditLog).values({
      id: newUlid(),
      actorId,
      action: "payment.manual_release",
      resourceType: "payment",
      resourceId: id,
      metadata: { note, mode },
      at: Date.now(),
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    logger.error("POST /api/v1/admin/payments/[id]/manual-release failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Failed to release payment" } },
      { status: 500 },
    );
  }
}
