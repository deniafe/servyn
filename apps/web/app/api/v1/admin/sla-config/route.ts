import "server-only";
import { type NextRequest, NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { createAdminRepository } from "@servyn/domain-admin";
import { SlaConfigSchema } from "@servyn/domain-admin";
import { createLogger } from "@servyn/observability";
import { requireAdminApi } from "@/lib/admin-auth";


const logger = createLogger({ service: "web", module: "api.admin.sla-config" });

export async function GET(): Promise<NextResponse> {
  const gate = await requireAdminApi("admin.sla.manage");
  if (!gate.ok) return gate.response;

  try {
    const repo = createAdminRepository(getDb());
    const config = await repo.getSlaConfig();
    return NextResponse.json({ ok: true, data: config ?? [] });
  } catch (err) {
    logger.error("GET /api/v1/admin/sla-config failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Failed" } },
      { status: 500 },
    );
  }
}

export async function PATCH(req: NextRequest): Promise<NextResponse> {
  const gate = await requireAdminApi("admin.sla.manage");
  if (!gate.ok) return gate.response;
  const { session } = gate;

  const rawBody: unknown = await req.json().catch(() => []);
  const normalizedBody =
    rawBody !== null &&
    typeof rawBody === "object" &&
    !Array.isArray(rawBody) &&
    "config" in rawBody
      ? (rawBody as { config: unknown }).config
      : rawBody;
  const parsed = SlaConfigSchema.safeParse(normalizedBody);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: { code: "BAD_REQUEST", message: "Invalid SLA config" } },
      { status: 400 },
    );
  }

  try {
    const repo = createAdminRepository(getDb());
    await repo.upsertSlaConfig(parsed.data, session.identity.user.id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    logger.error("PATCH /api/v1/admin/sla-config failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Failed to save SLA config" } },
      { status: 500 },
    );
  }
}
