import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { createCommerceRepository } from "@servyn/domain-commerce";
import { asUserId } from "@servyn/core";
import { createLogger } from "@servyn/observability";
import { appErrorResponse } from "@/lib/api-guard";
import { getCurrentIdentity } from "@/lib/auth";

const logger = createLogger({ service: "web", module: "api.cart" });

/** DELETE /api/v1/cart — clear entire cart for the signed-in user */
export async function DELETE(_req: NextRequest): Promise<NextResponse> {
  const session = await getCurrentIdentity();
  if (!session) {
    return NextResponse.json(
      { ok: false, error: { code: "UNAUTHORIZED", message: "Sign in to manage your basket." } },
      { status: 401 },
    );
  }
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

  try {
    const db = getDb();
    const repo = createCommerceRepository(db);
    await repo.clearCartForUser(asUserId(session.identity.user.id));
    return NextResponse.json({ ok: true });
  } catch (err) {
    logger.error("cart_clear_error", {
      userId: session.identity.user.id,
      error: err instanceof Error ? err.message : String(err),
    });
    return appErrorResponse(err);
  }
}
