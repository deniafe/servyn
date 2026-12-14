import { type NextRequest, NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { createVendorRepository } from "@servyn/domain-catalog";
import { SlotsQuerySchema, SlotsResponseSchema } from "@servyn/shared";
import { getClientIp } from "@servyn/observability";
import { createApiLogger, enforceRateLimit } from "@/lib/api-guard";
import { getSlots } from "@/lib/slots-cache";

const logger = createApiLogger("services.slots");

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: serviceId } = await params;

  // ── Rate limit ────────────────────────────────────────────────────────────
  const ip = getClientIp(req);
  const rateLimitError = await enforceRateLimit("search", ip);
  if (rateLimitError) return rateLimitError;

  // ── Validate query params ─────────────────────────────────────────────────
  const rawParams = Object.fromEntries(req.nextUrl.searchParams.entries());
  const parsed = SlotsQuerySchema.safeParse(rawParams);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "INVALID_PARAMS",
          message: "from and to must be valid YYYY-MM-DD dates",
          issues: parsed.error.issues,
        },
      },
      { status: 400 },
    );
  }

  const { from, to } = parsed.data;

  // Ensure from <= to
  if (from > to) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "INVALID_PARAMS",
          message: "from must not be after to",
        },
      },
      { status: 400 },
    );
  }

  // ── Service existence check via repository ────────────────────────────────
  const db = getDb();
  const service = await createVendorRepository(db).findServiceById(serviceId);

  if (!service || service.listingStatus !== "active") {
    return NextResponse.json(
      {
        ok: false,
        error: { code: "NOT_FOUND", message: "Service not found" },
      },
      { status: 404 },
    );
  }

  // ── Compute slots (Upstash-cached) ────────────────────────────────────────
  try {
    const days = await getSlots(db, serviceId, from, to, new Date(), {
      id: service.id,
      vendorId: service.vendorId,
      durationMinutes: service.durationMinutes,
      leadTimeMinutes: Math.max(service.leadTimeMinutes, 24 * 60),
      bufferMinutes: service.bufferMinutes,
    });

    // Determine effective to date (may have been clamped to 90 days)
    const effectiveTo = days[days.length - 1]?.date ?? from;
    const payload = SlotsResponseSchema.parse({
      serviceId,
      from,
      to: effectiveTo,
      days,
    });

    return NextResponse.json(payload, {
      headers: {
        "Cache-Control": "public, max-age=60, stale-while-revalidate=300",
      },
    });
  } catch (err) {
    logger.error("getSlots failed", {
      serviceId,
      from,
      to,
      err: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "SLOTS_UNAVAILABLE",
          message: "Availability is temporarily unavailable",
        },
      },
      { status: 500 },
    );
  }
}
