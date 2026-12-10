import "server-only";
import { NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { createLogger } from "@servyn/observability";
import { requireRole } from "@/lib/auth";
import { enforceRateLimit, appErrorResponse } from "@/lib/api-guard";
import { getStripeClient } from "@/lib/stripe";
import { createConnectService } from "@/lib/connect-service";

const logger = createLogger({ service: "web", module: "api.vendor.connect.status" });

export async function GET(): Promise<NextResponse> {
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

  if (!vendor.stripeAccountId) {
    return NextResponse.json({ ok: true, data: { connected: false } });
  }

  try {
    const stripe = getStripeClient();
    const connectSvc = createConnectService(stripe, getDb());
    const status = await connectSvc.retrieveAccountStatus(vendor.stripeAccountId);

    // Cache the status back to DB (fire-and-forget — don't block the response)
    connectSvc
      .updateCachedConnectStatus(vendor.id as string, status)
      .catch((e: unknown) =>
        logger.warn("connect_status_cache_failed", {
          error: e instanceof Error ? e.message : String(e),
        }),
      );

    logger.info("vendor_connect_status", {
      vendorId: vendor.id,
      chargesEnabled: status.chargesEnabled,
      payoutsEnabled: status.payoutsEnabled,
    });

    return NextResponse.json({
      ok: true,
      data: {
        connected: true,
        chargesEnabled: status.chargesEnabled,
        payoutsEnabled: status.payoutsEnabled,
        detailsSubmitted: status.detailsSubmitted,
        requirementsCurrentlyDue: status.requirementsCurrentlyDue,
      },
    });
  } catch (err) {
    logger.error("vendor_connect_status_error", {
      vendorId: vendor.id,
      error: err instanceof Error ? err.message : String(err),
    });
    return appErrorResponse(err);
  }
}
