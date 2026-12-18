import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { createProductRepository } from "@servyn/domain-catalog";
import { createAdminRepository } from "@servyn/domain-admin";
import { ListingReportInputSchema } from "@servyn/shared";
import { createLogger } from "@servyn/observability";
import { enforceRateLimit, appErrorResponse } from "@/lib/api-guard";
import { getCurrentIdentity } from "@/lib/auth";

const logger = createLogger({ service: "web", module: "api.products.report" });

/**
 * POST /api/v1/products/[slug]/report
 * Authenticated listing report → support_tickets row (queue listing_reports).
 * The admin worklist that surfaces the queue is U29 scope; the product itself
 * is never mutated here.
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ slug: string }> },
): Promise<NextResponse> {
  const session = await getCurrentIdentity();
  if (!session) {
    return NextResponse.json(
      { ok: false, error: { code: "UNAUTHORIZED", message: "Sign in to report a listing." } },
      { status: 401 },
    );
  }
  if (session.impersonatedBy) {
    return NextResponse.json(
      { ok: false, error: { code: "FORBIDDEN", message: "This action is disabled during read-only impersonation." } },
      { status: 403 },
    );
  }
  const rateLimited = await enforceRateLimit("report", session.identity.user.id);
  if (rateLimited) return rateLimited;

  const { slug } = await params;

  const body: unknown = await req.json().catch(() => ({}));
  const parsed = ListingReportInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "Choose a reason for the report.",
          details: parsed.error.flatten().fieldErrors,
        },
      },
      { status: 400 },
    );
  }

  try {
    const db = getDb();
    const record = await createProductRepository(db).findProductBySlug(slug);
    if (!record || record.listingStatus === "deleted") {
      return NextResponse.json(
        { ok: false, error: { code: "NOT_FOUND", message: "Product not found." } },
        { status: 404 },
      );
    }

    const detailSuffix = parsed.data.details?.trim()
      ? ` — ${parsed.data.details.trim().slice(0, 180)}`
      : "";
    const adminRepo = createAdminRepository(db);
    await adminRepo.insertSupportTicket({
      userId: session.identity.user.id,
      subject: `Listing report [${parsed.data.reason}]: ${record.title}${detailSuffix}`,
      state: "open",
      queue: "listing_reports",
      notes: [
        {
          id: `report-${Date.now()}`,
          adminId: "system",
          text: `Product listing reported (listing: ${record.id}) — reason: ${parsed.data.reason}.`,
          createdAt: new Date().toISOString(),
          subjectKind: "listing",
          subjectId: record.id,
        },
      ],
    });

    logger.info("listing_report_filed", {
      productId: record.id,
      reason: parsed.data.reason,
      reporterId: session.identity.user.id,
    });
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (err) {
    logger.error("listing_report_error", {
      slug,
      error: err instanceof Error ? err.message : String(err),
    });
    return appErrorResponse(err);
  }
}
