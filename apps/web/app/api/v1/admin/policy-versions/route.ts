import "server-only";
import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod/v4";
import { getDb } from "@servyn/db";
import { createAdminRepository } from "@servyn/domain-admin";
import { createLogger } from "@servyn/observability";
import { requireAdminApi } from "@/lib/admin-auth";
import { inngest } from "@/inngest/client";


const logger = createLogger({ service: "web", module: "api.admin.policy-versions" });

const CancellationRulesSchema = z.object({
  vendorCancelPct: z.number().int().min(0).max(100),
  customerMoreThan48hPct: z.number().int().min(0).max(100),
  customer24to48hPct: z.number().int().min(0).max(100),
  customerLess24hPct: z.number().int().min(0).max(100),
});

const RefundRulesSchema = z.object({
  noShowRefundPct: z.number().int().min(0).max(100),
});

const PostBodySchema = z.object({
  cancellationRules: CancellationRulesSchema.optional(),
  refundRules: RefundRulesSchema.optional(),
  requireReacceptance: z.boolean().optional(),
  effectiveDate: z
    .string()
    .min(1)
    .refine((v) => !Number.isNaN(Date.parse(v)), "Invalid effectiveDate"),
});

export async function GET(): Promise<NextResponse> {
  const gate = await requireAdminApi("admin.policy.manage");
  if (!gate.ok) return gate.response;

  try {
    const repo = createAdminRepository(getDb());
    const versions = await repo.findPolicyVersions(20);
    const serialized = versions.map((v) => ({
      ...v,
      effectiveFrom:
        v.effectiveFrom instanceof Date ? v.effectiveFrom.toISOString() : String(v.effectiveFrom),
      createdAt:
        v.createdAt instanceof Date ? v.createdAt.toISOString() : String(v.createdAt),
    }));
    return NextResponse.json({ ok: true, data: { versions: serialized } });
  } catch (err) {
    logger.error("GET /api/v1/admin/policy-versions failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Failed" } },
      { status: 500 },
    );
  }
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const gate = await requireAdminApi("admin.policy.manage");
  if (!gate.ok) return gate.response;
  const { session } = gate;

  const parsed = PostBodySchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: { code: "BAD_REQUEST", message: "effectiveDate is required" } },
      { status: 400 },
    );
  }

  const { cancellationRules, refundRules, requireReacceptance, effectiveDate } = parsed.data;
  const actorId = session.identity.user.id;

  try {
    const repo = createAdminRepository(getDb());
    const version = await repo.insertPolicyVersion(
      { cancellationRules, refundRules, requireReacceptance },
      new Date(effectiveDate),
      actorId,
    );

    // U31: when re-acceptance is required, trigger the notification fan-out
    if (requireReacceptance) {
      try {
        await inngest.send({
          name: "policy/version.created",
          data: {
            policyVersionId: version.id,
            versionLabel: version.version,
            effectiveDate:
              version.effectiveFrom instanceof Date
                ? version.effectiveFrom.toISOString().slice(0, 10)
                : String(version.effectiveFrom).slice(0, 10),
          },
        });
      } catch (sendErr) {
        logger.error("POST /api/v1/admin/policy-versions: failed to enqueue policy/version.created", {
          policyVersionId: version.id,
          err: sendErr instanceof Error ? sendErr.message : String(sendErr),
        });
      }
    }

    return NextResponse.json({ ok: true, data: version });
  } catch (err) {
    logger.error("POST /api/v1/admin/policy-versions failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Failed to create policy version" } },
      { status: 500 },
    );
  }
}
