import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { createAddressRepository } from "@servyn/domain-identity";
import { asUserId } from "@servyn/core";
import { SaveAddressInputSchema } from "@servyn/shared";
import { createLogger } from "@servyn/observability";
import { enforceRateLimit, appErrorResponse } from "@/lib/api-guard";
import { requireAuth } from "@/lib/auth";

const logger = createLogger({ service: "web", module: "api.addresses" });

/** GET /api/v1/addresses — list saved addresses */
export async function GET(_req: NextRequest): Promise<NextResponse> {
  const session = await requireAuth();

  try {
    const db = getDb();
    const repo = createAddressRepository(db);
    const addresses = await repo.findAddressesByUserId(asUserId(session.identity.user.id));
    return NextResponse.json({ ok: true, data: { addresses } });
  } catch (err) {
    logger.error("addresses_get_error", {
      userId: session.identity.user.id,
      error: err instanceof Error ? err.message : String(err),
    });
    return appErrorResponse(err);
  }
}

/** POST /api/v1/addresses — save a new address */
export async function POST(req: NextRequest): Promise<NextResponse> {
  const session = await requireAuth();
  if (session.impersonatedBy) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "IMPERSONATION_READ_ONLY",
          message: "This action is disabled during read-only impersonation.",
        },
      },
      { status: 403 },
    );
  }
  const rl = await enforceRateLimit("bulkEnquiry", session.identity.user.id);
  if (rl) return rl;

  const body: unknown = await req.json().catch(() => ({}));
  const parsed = SaveAddressInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "Please check all address fields.",
          details: parsed.error.flatten().fieldErrors,
        },
      },
      { status: 400 },
    );
  }

  try {
    const db = getDb();
    const repo = createAddressRepository(db);
    const userId = asUserId(session.identity.user.id);
    const address = await repo.insertAddress({
      userId,
      fullName: parsed.data.fullName,
      line1: parsed.data.line1,
      line2: parsed.data.line2,
      city: parsed.data.city,
      postcode: parsed.data.postcode,
      country: parsed.data.country ?? "GB",
      phone: parsed.data.phone,
      isDefault: parsed.data.saveForFuture ?? false,
    });

    // If saveForFuture, make it default
    if (parsed.data.saveForFuture) {
      await repo.setDefaultAddress(address.id, userId);
    }

    logger.info("address_created", { userId: session.identity.user.id, addressId: address.id });
    return NextResponse.json({ ok: true, data: { address } }, { status: 201 });
  } catch (err) {
    logger.error("address_post_error", {
      userId: session.identity.user.id,
      error: err instanceof Error ? err.message : String(err),
    });
    return appErrorResponse(err);
  }
}
