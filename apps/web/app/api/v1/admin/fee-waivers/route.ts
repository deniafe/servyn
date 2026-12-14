import "server-only";
import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod/v4";
import { getDb, feeWaivers, vendorProfiles, auditLog } from "@servyn/db";
import { eq, gte, or, isNull } from "@servyn/db";
import { createLogger } from "@servyn/observability";
import { requireAdminApi } from "@/lib/admin-auth";
import { newUlid } from "@servyn/core";


const logger = createLogger({ service: "web", module: "api.admin.fee-waivers" });

const PostBodySchema = z.object({
  vendorId: z.string().optional(),
  kind: z.enum(["early_adopter", "promo"]),
  startsOn: z.string(),
  endsOn: z.string().optional(),
  feeOverridePctBps: z.number().int().min(0).max(10000),
  promoCode: z.string().optional(),
});

export async function GET(): Promise<NextResponse> {
  const gate = await requireAdminApi("admin.fee_waivers.manage");
  if (!gate.ok) return gate.response;

  try {
    const db = getDb();
    const now = new Date();
    // Left-join vendor_profiles to resolve business name (AD-48 vendor-name resolution)
    const rows = await db
      .select({
        id: feeWaivers.id,
        kind: feeWaivers.kind,
        vendorId: feeWaivers.vendorId,
        vendorName: vendorProfiles.businessName,
        startsOn: feeWaivers.startsOn,
        endsOn: feeWaivers.endsOn,
        feeOverrideBps: feeWaivers.feeOverrideBps,
        promoCode: feeWaivers.promoCode,
        createdAt: feeWaivers.createdAt,
      })
      .from(feeWaivers)
      .leftJoin(vendorProfiles, eq(feeWaivers.vendorId, vendorProfiles.id))
      .where(or(isNull(feeWaivers.endsOn), gte(feeWaivers.endsOn, now)))
      .limit(100);

    const waivers = rows.map((r) => ({
      id: r.id,
      kind: r.kind,
      vendorId: r.vendorId ?? null,
      vendorName: r.vendorName ?? null,
      startsOn: r.startsOn instanceof Date ? r.startsOn.toISOString() : String(r.startsOn),
      endsOn: r.endsOn ? (r.endsOn instanceof Date ? r.endsOn.toISOString() : String(r.endsOn)) : null,
      feeOverridePctBps: r.feeOverrideBps,
      promoCode: r.promoCode ?? null,
      createdAt: r.createdAt instanceof Date ? r.createdAt.toISOString() : String(r.createdAt),
    }));

    return NextResponse.json({ ok: true, data: { waivers } });
  } catch (err) {
    logger.error("GET /api/v1/admin/fee-waivers failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Failed" } },
      { status: 500 },
    );
  }
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const gate = await requireAdminApi("admin.fee_waivers.manage");
  if (!gate.ok) return gate.response;
  const { session } = gate;

  const parsed = PostBodySchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: { code: "BAD_REQUEST", message: "Invalid fee waiver data" } },
      { status: 400 },
    );
  }

  const { vendorId, kind, startsOn, endsOn, feeOverridePctBps, promoCode } = parsed.data;
  const startsOnDate = new Date(startsOn);
  if (Number.isNaN(startsOnDate.getTime())) {
    return NextResponse.json(
      { ok: false, error: { code: "BAD_REQUEST", message: "Invalid startsOn date" } },
      { status: 400 },
    );
  }
  let endsOnDate: Date | null = null;
  if (endsOn) {
    endsOnDate = new Date(endsOn);
    if (Number.isNaN(endsOnDate.getTime())) {
      return NextResponse.json(
        { ok: false, error: { code: "BAD_REQUEST", message: "Invalid endsOn date" } },
        { status: 400 },
      );
    }
    if (endsOnDate < startsOnDate) {
      return NextResponse.json(
        { ok: false, error: { code: "BAD_REQUEST", message: "endsOn must be on or after startsOn" } },
        { status: 400 },
      );
    }
  }

  const actorId = session.identity.user.id;
  const db = getDb();

  try {
    const id = newUlid();
    const [row] = await db
      .insert(feeWaivers)
      .values({
        id,
        vendorId: vendorId?.trim() ? vendorId.trim() : null,
        kind,
        startsOn: startsOnDate,
        endsOn: endsOnDate, // null = open-ended waiver (AD-48)
        feeOverrideBps: feeOverridePctBps,
        promoCode: promoCode ?? null,
        createdAt: new Date(),
      })
      .returning();

    await db.insert(auditLog).values({
      id: newUlid(),
      actorId,
      action: "fee_waiver.create",
      resourceType: "fee_waiver",
      resourceId: id,
      metadata: { kind, feeOverridePctBps, promoCode },
      at: Date.now(),
    });

    return NextResponse.json({ ok: true, data: row });
  } catch (err) {
    logger.error("POST /api/v1/admin/fee-waivers failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Failed to create fee waiver" } },
      { status: 500 },
    );
  }
}
