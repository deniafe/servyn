import "server-only";
import { NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { createAdminRepository } from "@servyn/domain-admin";
import { createLogger } from "@servyn/observability";
import { requireAdminApi } from "@/lib/admin-auth";


const logger = createLogger({ service: "web", module: "api.admin.vendors.detail" });

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const gate = await requireAdminApi("admin.vendors.read");
  if (!gate.ok) return gate.response;

  const { id } = await params;

  try {
    const repo = createAdminRepository(getDb());
    const vendor = await repo.findVendorDetailForAdmin(id);
    if (!vendor) {
      return NextResponse.json(
        { ok: false, error: { code: "NOT_FOUND", message: "Vendor not found" } },
        { status: 404 },
      );
    }
    const serialized = {
      ...vendor,
      joinedAt: vendor.joinedAt instanceof Date ? vendor.joinedAt.toISOString() : String(vendor.joinedAt),
    };
    return NextResponse.json({ ok: true, data: serialized });
  } catch (err) {
    logger.error("GET /api/v1/admin/vendors/[id] failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Failed" } },
      { status: 500 },
    );
  }
}
