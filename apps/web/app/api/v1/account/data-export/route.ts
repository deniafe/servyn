import "server-only";
import { NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { createGdprRepository } from "@servyn/domain-gdpr";
import { createLogger } from "@servyn/observability";
import { enforceRateLimit, appErrorResponse } from "@/lib/api-guard";
import { requireAuth } from "@/lib/auth";

const logger = createLogger({ service: "web", module: "api.account.data-export" });

/** GET /api/v1/account/data-export — download everything we hold about the signed-in user (JSON). */
export async function GET(): Promise<NextResponse> {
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

  try {
    const repo = createGdprRepository(getDb());
    const data = await repo.collectUserData(userId);
    await repo.recordAudit(userId, "gdpr_export.self_service");
    logger.info("gdpr_export_generated", { userId });

    const stamp = new Date().toISOString().slice(0, 10);
    return new NextResponse(JSON.stringify(data, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="servyn-my-data-${stamp}.json"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    logger.error("gdpr_export_error", {
      userId,
      error: err instanceof Error ? err.message : String(err),
    });
    return appErrorResponse(err);
  }
}
