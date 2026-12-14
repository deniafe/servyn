import "server-only";
import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { appErrorResponse, enforceRateLimit } from "@/lib/api-guard";
import { getDb } from "@servyn/db";
import { createFavouritesRepository } from "@servyn/domain-booking";
import { asUserId, asVendorId } from "@servyn/core";
import { ToggleFavouriteBodySchema } from "@servyn/shared";

/** GET /api/v1/favourites — list the signed-in customer's saved vendors. */
export async function GET(): Promise<NextResponse> {
  const session = await requireAuth();
  const rateLimited = await enforceRateLimit("api", session.identity.user.id as string);
  if (rateLimited) return rateLimited;

  try {
    const db = getDb();
    const repo = createFavouritesRepository(db);
    const items = await repo.listFavourites(asUserId(session.identity.user.id as string));

    return NextResponse.json({
      ok: true,
      data: {
        items: items.map((item) => ({
          favouriteId: item.favouriteId,
          vendorId: item.vendorId,
          vendorSlug: item.vendorSlug,
          businessName: item.businessName,
          ratingAvg: item.ratingAvg,
          ratingCount: item.ratingCount,
          verificationStatus: item.verificationStatus,
          savedAt: item.savedAt.toISOString(),
          service: item.service,
        })),
      },
    });
  } catch (err) {
    return appErrorResponse(err);
  }
}

/** POST /api/v1/favourites — save a vendor. Idempotent. */
export async function POST(req: Request): Promise<NextResponse> {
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
  const rateLimited = await enforceRateLimit("api", session.identity.user.id as string);
  if (rateLimited) return rateLimited;

  try {
    const body: unknown = await req.json();
    const parsed = ToggleFavouriteBodySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: { code: "VALIDATION_ERROR", message: "vendorId is required." } },
        { status: 400 },
      );
    }

    const db = getDb();
    const repo = createFavouritesRepository(db);
    await repo.addFavourite(
      asUserId(session.identity.user.id as string),
      asVendorId(parsed.data.vendorId),
    );

    return NextResponse.json({ ok: true });
  } catch (err) {
    return appErrorResponse(err);
  }
}
