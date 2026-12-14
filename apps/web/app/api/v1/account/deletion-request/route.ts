import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@servyn/db";
import { createGdprRepository } from "@servyn/domain-gdpr";
import { createLogger } from "@servyn/observability";
import { enforceRateLimit, appErrorResponse } from "@/lib/api-guard";
import { requireAuth } from "@/lib/auth";

const logger = createLogger({ service: "web", module: "api.account.deletion-request" });

const BodySchema = z.object({
  reason: z.string().trim().max(1000).optional(),
  confirm: z.literal(true),
});

/** POST /api/v1/account/deletion-request — ask for the account to be erased (reviewed by admin). */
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
  const userId = session.identity.user.id as string;
  const rateLimited = await enforceRateLimit("bulkEnquiry", userId);
  if (rateLimited) return rateLimited;

  const body: unknown = await req.json().catch(() => ({}));
  const parsed = BodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: { code: "VALIDATION_ERROR", message: "Please confirm that you want to delete your account." },
      },
      { status: 400 },
    );
  }

  try {
    const repo = createGdprRepository(getDb());

    const blockers = await repo.findDeletionBlockers(userId);
    if (blockers.length > 0) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "ERASURE_BLOCKED",
            message: "Some activity must finish before your account can be deleted.",
            details: blockers,
          },
        },
        { status: 409 },
      );
    }

    const existing = await repo.findOpenErasureRequest(userId);
    if (existing) {
      return NextResponse.json({ ok: true, data: { request: existing, alreadyRequested: true } });
    }

    const request = await repo.createErasureRequest(userId, parsed.data.reason ?? null);
    await repo.recordAudit(userId, "gdpr_erasure.requested", { ticketId: request.ticketId });
    logger.info("gdpr_erasure_requested", { userId, ticketId: request.ticketId });
    return NextResponse.json({ ok: true, data: { request, alreadyRequested: false } }, { status: 201 });
  } catch (err) {
    logger.error("gdpr_erasure_error", {
      userId,
      error: err instanceof Error ? err.message : String(err),
    });
    return appErrorResponse(err);
  }
}
