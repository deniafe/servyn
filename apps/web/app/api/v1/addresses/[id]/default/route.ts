import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { createAddressRepository } from "@servyn/domain-identity";
import { asUserId } from "@servyn/core";
import { createLogger } from "@servyn/observability";
import { appErrorResponse } from "@/lib/api-guard";
import { getCurrentIdentity } from "@/lib/auth";

const logger = createLogger({ service: "web", module: "api.addresses.default" });

/** PATCH /api/v1/addresses/[id]/default — set default address */
export async function PATCH(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const session = await getCurrentIdentity();
  if (!session) {
    return NextResponse.json(
      { ok: false, error: { code: "UNAUTHORIZED", message: "Sign in required." } },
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

  const { id } = await context.params;

  try {
    const db = getDb();
    const repo = createAddressRepository(db);
    const userId = asUserId(session.identity.user.id);
    const existing = await repo.findAddressById(id, userId);
    if (!existing) {
      return NextResponse.json(
        { ok: false, error: { code: "NOT_FOUND", message: "Address not found." } },
        { status: 404 },
      );
    }
    await repo.setDefaultAddress(id, userId);
    return NextResponse.json({ ok: true });
  } catch (err) {
    logger.error("address_default_error", {
      userId: session.identity.user.id,
      id,
      error: err instanceof Error ? err.message : String(err),
    });
    return appErrorResponse(err);
  }
}
