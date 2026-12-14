import "server-only";
import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod/v4";
import { asUserId, asPolicyVersionId, newUlid } from "@servyn/core";
import { getDb, auditLog } from "@servyn/db";
import { createIdentityRepository } from "@servyn/domain-identity";
import { createBookingRepository } from "@servyn/domain-booking";
import { createLogger } from "@servyn/observability";
import { getCurrentIdentity } from "@/lib/auth";
import { enforceRateLimit } from "@/lib/api-guard";

const logger = createLogger({ service: "web", module: "api.policy.accept" });

const BodySchema = z.object({
  policyVersionId: z.string().min(1),
});

export async function POST(req: NextRequest): Promise<NextResponse> {
  const session = await getCurrentIdentity();
  if (!session) {
    return NextResponse.json(
      { ok: false, error: { code: "UNAUTHORIZED", message: "Sign in required" } },
      { status: 401 },
    );
  }
  if (session.identity.user.status !== "active") {
    return NextResponse.json(
      { ok: false, error: { code: "FORBIDDEN", message: "Account is not active" } },
      { status: 403 },
    );
  }
  if (session.impersonatedBy) {
    return NextResponse.json(
      {
        ok: false,
        error: { code: "FORBIDDEN", message: "Cannot accept policies while impersonating a user" },
      },
      { status: 403 },
    );
  }

  const rateLimited = await enforceRateLimit("api", session.identity.user.id as string);
  if (rateLimited) return rateLimited;

  const body: unknown = await req.json().catch(() => null);
  const parsed = BodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: { code: "BAD_REQUEST", message: "policyVersionId is required" } },
      { status: 400 },
    );
  }

  const { policyVersionId } = parsed.data;
  const db = getDb();

  try {
    // Verify the policy version exists
    const bookingRepo = createBookingRepository(db);
    const version = await bookingRepo.findPolicyVersionById(asPolicyVersionId(policyVersionId));
    if (!version) {
      return NextResponse.json(
        { ok: false, error: { code: "NOT_FOUND", message: "Policy version not found" } },
        { status: 404 },
      );
    }

    const userId = asUserId(session.identity.user.id as string);
    await db.transaction(async (tx) => {
      const identityRepo = createIdentityRepository(tx);
      await identityRepo.updateLastAcceptedPolicyVersion(userId, policyVersionId);

      await tx.insert(auditLog).values({
        id: newUlid(),
        actorId: session.identity.user.id as string,
        action: "policy.accepted",
        resourceType: "policy_version",
        resourceId: policyVersionId,
        metadata: { version: version.version },
        at: Date.now(),
      });
    });

    logger.info("policy.accepted", {
      userId: session.identity.user.id,
      policyVersionId,
      version: version.version,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    logger.error("policy.accept_failed", {
      userId: session.identity.user.id,
      policyVersionId,
      error: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Failed to record acceptance" } },
      { status: 500 },
    );
  }
}
