import { NextResponse } from "next/server";
import { z } from "zod/v4";
import { getClientIp } from "@servyn/observability";
import { createApiLogger, enforceRateLimit } from "@/lib/api-guard";
import { getCurrentIdentity } from "@/lib/auth";
import { getStripeClient } from "@/lib/stripe";

const logger = createApiLogger("api.demo.stripe.checkout");

const CheckoutRequestSchema = z.object({
  invoiceId: z.string().min(1),
  title: z.string().min(1).max(160),
  subtotalMinor: z.number().int().positive(),
  feeMinor: z.number().int().nonnegative(),
  totalMinor: z.number().int().positive(),
  kind: z.enum(["service", "product"]),
  providerName: z.string().min(1).max(120),
});

export async function POST(request: Request): Promise<NextResponse> {
  if (process.env["NODE_ENV"] === "production") {
    return NextResponse.json(
      { ok: false, error: { code: "NOT_FOUND", message: "Not found" } },
      { status: 404 },
    );
  }

  const current = await getCurrentIdentity();
  if (!current) {
    return NextResponse.json(
      { ok: false, error: { code: "UNAUTHENTICATED", message: "Authentication required" } },
      { status: 401 },
    );
  }

  const rateLimitError = await enforceRateLimit("api", getClientIp(request));
  if (rateLimitError) return rateLimitError;

  const body: unknown = await request.json().catch(() => null);
  const parsed = CheckoutRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: { code: "VALIDATION_ERROR", message: "Invalid checkout request" } },
      { status: 400 },
    );
  }

  const stripeKey = process.env["STRIPE_SECRET_KEY"]?.trim();

  if (!stripeKey) {
    const sessionId = `cs_test_servyn_${Date.now()}`;
    logger.info("demo_stripe_test_checkout", {
      invoiceId: parsed.data.invoiceId,
      totalMinor: parsed.data.totalMinor,
    });
    return NextResponse.json({
      ok: true,
      mode: "test_checkout",
      sessionId,
    });
  }

  try {
    const stripe = getStripeClient();
    const pi = await stripe.paymentIntents.create({
      amount: parsed.data.totalMinor,
      currency: "gbp",
      description: `${parsed.data.title} — ${parsed.data.providerName}`,
      metadata: {
        invoiceId: parsed.data.invoiceId,
        kind: parsed.data.kind,
        subtotalMinor: String(parsed.data.subtotalMinor),
        feeMinor: String(parsed.data.feeMinor),
      },
    });

    if (!pi.client_secret) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "STRIPE_ERROR",
            message: "Stripe payment could not be initialized. Please try again.",
          },
        },
        { status: 502 },
      );
    }

    logger.info("stripe_payment_intent_created", {
      invoiceId: parsed.data.invoiceId,
      paymentIntentId: pi.id,
    });

    return NextResponse.json({
      ok: true,
      mode: "payment_intent",
      paymentIntentId: pi.id,
      clientSecret: pi.client_secret,
    });
  } catch (err) {
    logger.error("stripe_checkout_error", {
      error: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "STRIPE_ERROR",
          message: "Unable to reach Stripe checkout. Please try again.",
        },
      },
      { status: 502 },
    );
  }
}
