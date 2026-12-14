import "server-only";
import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { appErrorResponse, enforceRateLimit } from "@/lib/api-guard";
import { getDb } from "@servyn/db";
import { createFavouritesRepository } from "@servyn/domain-booking";
import { asUserId, asVendorId } from "@servyn/core";

/** DELETE /api/v1/favourites/[vendorId] — remove a saved vendor. No-ops if not saved. */
export async function DELETE(
  _req: Request,
  ctx: { params: Promise<{ vendorId: string }> },
): Promise<NextResponse> {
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
    const { vendorId } = await ctx.params;

    const db = getDb();
    const repo = createFavouritesRepository(db);
    await repo.removeFavourite(
      asUserId(session.identity.user.id as string),
      asVendorId(vendorId),
    );

    return NextResponse.json({ ok: true });
  } catch (err) {
    return appErrorResponse(err);
  }
}
