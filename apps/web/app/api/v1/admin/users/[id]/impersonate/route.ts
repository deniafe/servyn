import "server-only";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getDb, users, auditLog } from "@servyn/db";
import { eq } from "@servyn/db";
import { createLogger } from "@servyn/observability";
import { requireAdminApi } from "@/lib/admin-auth";
import {
  IMPERSONATE_COOKIE,
  IMPERSONATE_TTL_MS,
  signImpersonationToken,
} from "@/lib/impersonate";
import { newUlid } from "@servyn/core";

const logger = createLogger({ service: "web", module: "api.admin.users.impersonate" });

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const gate = await requireAdminApi("admin.users.impersonate");
  if (!gate.ok) return gate.response;
  const { session } = gate;

  const { id } = await params;
  const actorId = session.identity.user.id;
  const actorClerkId = session.clerkUserId;
  const db = getDb();

  try {
    const [targetUser] = await db
      .select({
        id: users.id,
        clerkUserId: users.clerkUserId,
        email: users.email,
        isAdmin: users.isAdmin,
      })
      .from(users)
      .where(eq(users.id, id))
      .limit(1);

    if (!targetUser) {
      return NextResponse.json(
        { ok: false, error: { code: "NOT_FOUND", message: "User not found" } },
        { status: 404 },
      );
    }

    if (targetUser.isAdmin) {
      return NextResponse.json(
        { ok: false, error: { code: "FORBIDDEN", message: "Cannot impersonate admin users" } },
        { status: 403 },
      );
    }

    const expiresAt = Date.now() + IMPERSONATE_TTL_MS;
    const cookieValue = signImpersonationToken({
      targetClerkId: targetUser.clerkUserId,
      actorClerkId,
      targetEmail: targetUser.email,
      expiresAt,
    });

    await db.insert(auditLog).values({
      id: newUlid(),
      actorId,
      action: "impersonation.start",
      resourceType: "user",
      resourceId: id,
      metadata: {
        targetClerkId: targetUser.clerkUserId,
        actorClerkId,
        expiresAt,
      },
      at: Date.now(),
    });

    const cookieStore = await cookies();
    cookieStore.set(IMPERSONATE_COOKIE, cookieValue, {
      httpOnly: true,
      sameSite: "strict",
      path: "/",
      maxAge: Math.floor(IMPERSONATE_TTL_MS / 1000),
      secure: process.env["NODE_ENV"] === "production",
    });

    return NextResponse.json({ ok: true, data: { expiresAt } });
  } catch (err) {
    logger.error("POST /api/v1/admin/users/[id]/impersonate failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Failed to start impersonation" } },
      { status: 500 },
    );
  }
}
