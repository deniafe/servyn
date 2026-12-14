import "server-only";
import { NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { createMessagingRepository } from "@servyn/domain-messaging";
import { createLogger } from "@servyn/observability";
import { appErrorResponse } from "@/lib/api-guard";
import { getCurrentIdentity } from "@/lib/auth";

const logger = createLogger({ service: "web", module: "api.users.me.blocks" });

/** GET /api/v1/users/me/blocks — list blocked users for the current user */
export async function GET(): Promise<NextResponse> {
  const session = await getCurrentIdentity();
  if (!session) {
    return NextResponse.json(
      { ok: false, error: { code: "UNAUTHORIZED", message: "Sign in required." } },
      { status: 401 },
    );
  }
  const userId = session.identity.user.id as string;

  try {
    const db = getDb();
    const blocks = await createMessagingRepository(db).findBlocksByBlocker(userId);

    const data = blocks.map((b) => ({
      id: b.id,
      blockedId: b.blockedId,
      blockedDisplayName: b.blockedDisplayName,
      blockedEmail: b.blockedEmail,
      blockedRoles: b.blockedRoles,
      createdAt: b.createdAt.toISOString(),
    }));

    return NextResponse.json({ ok: true, data: { blocks: data } });
  } catch (err) {
    logger.error("blocks_get_error", {
      userId,
      error: err instanceof Error ? err.message : String(err),
    });
    return appErrorResponse(err);
  }
}
