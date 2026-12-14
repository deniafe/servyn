import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { createMessagingRepository } from "@servyn/domain-messaging";
import { createAdminRepository } from "@servyn/domain-admin";
import { createLogger } from "@servyn/observability";
import { appErrorResponse } from "@/lib/api-guard";
import { getCurrentIdentity } from "@/lib/auth";

const logger = createLogger({ service: "web", module: "api.users.block" });

/** POST /api/v1/users/[id]/block — block a user */
export async function POST(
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
      { ok: false, error: { code: "FORBIDDEN", message: "This action is disabled during read-only impersonation." } },
      { status: 403 },
    );
  }
  const userId = session.identity.user.id as string;
  const { id: targetId } = await context.params;

  if (targetId === userId) {
    return NextResponse.json(
      { ok: false, error: { code: "VALIDATION_ERROR", message: "You cannot block yourself." } },
      { status: 400 },
    );
  }

  try {
    const db = getDb();
    const messagingRepo = createMessagingRepository(db);

    // Check if already blocked (idempotent)
    const existing = await messagingRepo.findBlockByPair(userId, targetId);
    if (existing) {
      return NextResponse.json({ ok: true, data: { blockId: existing.id } }, { status: 200 });
    }

    const block = await messagingRepo.insertUserBlock(userId, targetId);

    await createAdminRepository(db).insertAuditLogEntry({
      actorId: userId,
      action: "user.block",
      resourceType: "user",
      resourceId: targetId,
      metadata: { blockId: block.id },
      at: Date.now(),
    });

    logger.info("user_blocked", { blockerId: userId, blockedId: targetId, blockId: block.id });
    return NextResponse.json({ ok: true, data: { blockId: block.id } }, { status: 201 });
  } catch (err) {
    logger.error("block_post_error", {
      userId,
      targetId,
      error: err instanceof Error ? err.message : String(err),
    });
    return appErrorResponse(err);
  }
}

/** DELETE /api/v1/users/[id]/block — unblock a user */
export async function DELETE(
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
      { ok: false, error: { code: "FORBIDDEN", message: "This action is disabled during read-only impersonation." } },
      { status: 403 },
    );
  }
  const userId = session.identity.user.id as string;
  const { id: targetId } = await context.params;

  try {
    const db = getDb();
    await createMessagingRepository(db).deleteUserBlock(userId, targetId);

    logger.info("user_unblocked", { blockerId: userId, blockedId: targetId });
    return NextResponse.json({ ok: true, data: null }, { status: 200 });
  } catch (err) {
    logger.error("unblock_delete_error", {
      userId,
      targetId,
      error: err instanceof Error ? err.message : String(err),
    });
    return appErrorResponse(err);
  }
}
