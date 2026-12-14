import "server-only";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { auth } from "@clerk/nextjs/server";
import { getDb, users, auditLog } from "@servyn/db";
import { eq } from "@servyn/db";
import { createLogger } from "@servyn/observability";
import { IMPERSONATE_COOKIE, verifyImpersonationToken } from "@/lib/impersonate";
import { newUlid } from "@servyn/core";

const logger = createLogger({ service: "web", module: "api.impersonation.stop" });

export async function POST(): Promise<NextResponse> {
  const { userId: clerkUserId } = await auth();
  if (!clerkUserId) {
    return NextResponse.json(
      { ok: false, error: { code: "UNAUTHORIZED", message: "Sign in required" } },
      { status: 401 },
    );
  }

  const cookieStore = await cookies();
  const token = cookieStore.get(IMPERSONATE_COOKIE)?.value;
  const payload = verifyImpersonationToken(token);

  cookieStore.delete(IMPERSONATE_COOKIE);

  if (payload && payload.actorClerkId === clerkUserId) {
    try {
      const db = getDb();
      const [actor] = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.clerkUserId, clerkUserId))
        .limit(1);

      if (actor) {
        await db.insert(auditLog).values({
          id: newUlid(),
          actorId: actor.id,
          action: "impersonation.end",
          resourceType: "user",
          resourceId: payload.targetClerkId,
          metadata: {
            targetClerkId: payload.targetClerkId,
            actorClerkId: clerkUserId,
          },
          at: Date.now(),
        });
      }
    } catch (err) {
      logger.warn("Failed to record impersonation.end audit entry", {
        err: err instanceof Error ? err.message : String(err),
      });
    }
  }

  return NextResponse.json({ ok: true });
}
