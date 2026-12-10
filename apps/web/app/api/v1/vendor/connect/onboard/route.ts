import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { createLogger } from "@servyn/observability";
import { requireRole } from "@/lib/auth";
import { enforceRateLimit, appErrorResponse } from "@/lib/api-guard";
import { getStripeClient } from "@/lib/stripe";
import { createConnectService } from "@/lib/connect-service";

const logger = createLogger({ service: "web", module: "api.vendor.connect.onboard" });

export async function POST(req: NextRequest): Promise<NextResponse> {
  const gate = await requireRole("vendor", { requireMfa: true, returnTo: "/vendor/connect" });
  if (!gate.allowed) {
    return NextResponse.json(
      { ok: false, error: { code: "FORBIDDEN", message: "Vendor role required." } },
      { status: 403 },
    );
  }

  const session = gate.session;
  const rateLimited = await enforceRateLimit("api", session.identity.user.id as string);
  if (rateLimited) return rateLimited;

  const vendor = session.identity.vendorProfile;
  if (!vendor) {
    return NextResponse.json(
      { ok: false, error: { code: "FORBIDDEN", message: "Vendor profile not found." } },
      { status: 403 },
    );
  }

  try {
    const origin = new URL(req.url).origin;
    const returnUrl = `${origin}/vendor/connect/return`;
    const refreshUrl = `${origin}/vendor/connect/refresh`;

    const db = getDb();
    const stripe = getStripeClient();
    const connectSvc = createConnectService(stripe, db);

    const stripeAccountId = await connectSvc.getOrCreateExpressAccount(
      vendor.id as string,
      session.identity.user.email,
    );

    const accountLinkUrl = await connectSvc.createAccountLink(
      stripeAccountId,
      returnUrl,
      refreshUrl,
    );

    logger.info("vendor_connect_onboard", {
      vendorId: vendor.id,
      hasExistingAccount: !!vendor.stripeAccountId,
    });

    return NextResponse.json({ ok: true, data: { url: accountLinkUrl } });
  } catch (err) {
    logger.error("vendor_connect_onboard_error", {
      vendorId: vendor.id,
      error: err instanceof Error ? err.message : String(err),
    });
    return appErrorResponse(err);
  }
}
