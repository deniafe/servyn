import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@servyn/db";
import { createProductRepository } from "@servyn/domain-catalog";
import { createCommerceRepository } from "@servyn/domain-commerce";
import { StockAlertInputSchema } from "@servyn/shared";
import { createLogger, getClientIp, verifyTurnstileToken } from "@servyn/observability";
import { enforceRateLimit, appErrorResponse } from "@/lib/api-guard";
import { getCurrentIdentity } from "@/lib/auth";
import { inngest } from "@/inngest/client";

const StockAlertRequestSchema = StockAlertInputSchema.extend({
  turnstileToken: z.string().optional(),
});

const logger = createLogger({ service: "web", module: "api.products.stock-alerts" });

/**
 * POST /api/v1/products/[slug]/stock-alerts
 * Back-in-stock capture for an out-of-stock active product. Idempotent per
 * (product, email). When the visitor is signed in, an in-app + email
 * confirmation fans out through notification/send.
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ slug: string }> },
): Promise<NextResponse> {
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    req.headers.get("x-real-ip") ??
    "unknown";
  const rateLimited = await enforceRateLimit("stockAlert", ip);
  if (rateLimited) return rateLimited;

  const { slug } = await params;

  const body: unknown = await req.json().catch(() => ({}));
  const parsed = StockAlertRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "Enter a valid email address.",
          details: parsed.error.flatten().fieldErrors,
        },
      },
      { status: 422 },
    );
  }

  const rateLimitedByEmail = await enforceRateLimit("stockAlert", parsed.data.email);
  if (rateLimitedByEmail) return rateLimitedByEmail;

  const turnstile = await verifyTurnstileToken(parsed.data.turnstileToken, getClientIp(req));
  if (!turnstile.success) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "BOT_CHECK_FAILED",
          message: "Security check failed. Please try again.",
        },
      },
      { status: 400 },
    );
  }

  try {
    const db = getDb();
    const record = await createProductRepository(db).findProductBySlug(slug);
    if (!record || record.listingStatus !== "active") {
      return NextResponse.json(
        { ok: false, error: { code: "NOT_FOUND", message: "Product not found." } },
        { status: 404 },
      );
    }
    if (record.stock > 0) {
      return NextResponse.json(
        {
          ok: false,
          error: { code: "CONFLICT", message: "This product is already in stock." },
        },
        { status: 409 },
      );
    }

    const submittedEmail = parsed.data.email.trim().toLowerCase();
    const session = await getCurrentIdentity();
    const commerceRepo = createCommerceRepository(db);
    await commerceRepo.insertStockAlert({
      productId: record.id,
      email: submittedEmail,
      userId: session?.identity.user.id ?? null,
    });

    if (session) {
      await inngest.send({
        name: "notification/send",
        data: {
          userId: session.identity.user.id,
          eventType: "stock_alert_confirmed",
          channels: ["email", "in_app"],
          email: {
            to: submittedEmail,
            subject: `We'll tell you when ${record.title} is back`,
            text: `Thanks — you'll get an email as soon as ${record.title} is back in stock.`,
          },
          inApp: {
            title: "Back-in-stock alert set",
            body: `We'll message you when ${record.title} is back in stock.`,
          },
        },
      });
    }

    logger.info("stock_alert_registered", { productId: record.id });
    return NextResponse.json({ ok: true, data: { registered: true } }, { status: 201 });
  } catch (err) {
    logger.error("stock_alert_error", {
      slug,
      error: err instanceof Error ? err.message : String(err),
    });
    return appErrorResponse(err);
  }
}
