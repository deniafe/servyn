import "server-only";
import { type NextRequest, NextResponse } from "next/server";
import { desc, eq, getDb } from "@servyn/db";
import { verifications, vendorProfiles } from "@servyn/db";
import { createLogger } from "@servyn/observability";
import { requireAdminApi } from "@/lib/admin-auth";
import { VerificationStateDtoSchema } from "@servyn/shared";

const logger = createLogger({ service: "web", module: "api.admin.verifications" });

export interface AdminVerificationItem {
  id: string;
  vendorId: string;
  kind: string;
  state: string;
  objectKey: string | null;
  expiresOn: string | null;
  metadata?: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
  businessName: string;
  vendorSlug: string;
}

export async function GET(req: NextRequest): Promise<NextResponse> {
  const gate = await requireAdminApi("admin.verifications.review");
  if (!gate.ok) return gate.response;

  const stateParam = req.nextUrl.searchParams.get("state");
  const stateFilter = stateParam ? VerificationStateDtoSchema.safeParse(stateParam) : null;

  try {
    const db = getDb();

    // Raw join — admin domain service (U29) will own this properly.
    const rows = await db
      .select({
        id: verifications.id,
        vendorId: verifications.vendorId,
        kind: verifications.kind,
        state: verifications.state,
        objectKey: verifications.objectKey,
        expiresOn: verifications.expiresOn,
        metadata: verifications.metadata,
        createdAt: verifications.createdAt,
        updatedAt: verifications.updatedAt,
        businessName: vendorProfiles.businessName,
        vendorSlug: vendorProfiles.slug,
      })
      .from(verifications)
      .innerJoin(vendorProfiles, eq(verifications.vendorId, vendorProfiles.id))
      .where(stateFilter?.success ? eq(verifications.state, stateFilter.data) : undefined)
      .orderBy(desc(verifications.createdAt))
      .limit(100);

    const items: AdminVerificationItem[] = rows.map((r) => ({
      id: r.id,
      vendorId: r.vendorId,
      kind: r.kind,
      state: r.state,
      objectKey: r.objectKey ?? null,
      expiresOn: r.expiresOn?.toISOString() ?? null,
      metadata: r.metadata as Record<string, unknown> | undefined,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
      businessName: r.businessName,
      vendorSlug: r.vendorSlug,
    }));

    return NextResponse.json({ ok: true, data: { items, total: items.length } });
  } catch (err) {
    logger.error("GET /api/v1/admin/verifications failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Failed" } },
      { status: 500 },
    );
  }
}
