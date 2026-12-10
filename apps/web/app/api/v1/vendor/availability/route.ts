import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { createLogger } from "@servyn/observability";
import { AvailabilityPatchSchema } from "@servyn/shared";
import { requireRole } from "@/lib/auth";
import { enforceRateLimit } from "@/lib/api-guard";
import { applyAvailabilityPatch } from "@/lib/availability-service";

const logger = createLogger({ service: "web", module: "api.vendor.availability" });

export async function PATCH(req: NextRequest): Promise<NextResponse> {
  const gate = await requireRole("vendor", { requireMfa: false });
  if (!gate.allowed) {
    return NextResponse.json({ ok: false, error: { code: "FORBIDDEN" } }, { status: 403 });
  }

  const rateLimited = await enforceRateLimit("api", gate.session.identity.user.id as string);
  if (rateLimited) return rateLimited;

  const vendor = gate.session.identity.vendorProfile;
  if (!vendor) {
    return NextResponse.json(
      { ok: false, error: { code: "NOT_FOUND", message: "Vendor profile not found." } },
      { status: 404 },
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: { code: "BAD_REQUEST", message: "Invalid JSON." } },
      { status: 400 },
    );
  }

  const parsed = AvailabilityPatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "VALIDATION_ERROR",
          message: parsed.error.issues[0]?.message ?? "Invalid payload.",
        },
      },
      { status: 422 },
    );
  }

  try {
    const result = await applyAvailabilityPatch(vendor.id as string, parsed.data);
    if (!result.ok) {
      return NextResponse.json(
        { ok: false, error: { code: result.code, message: result.message } },
        { status: 404 },
      );
    }
  } catch (err) {
    logger.error("availability patch failed", {
      vendorId: vendor.id,
      kind: parsed.data.kind,
      error: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Could not update availability." } },
      { status: 500 },
    );
  }

  logger.info("availability patched", { vendorId: vendor.id, kind: parsed.data.kind });
  return NextResponse.json({ ok: true });
}
