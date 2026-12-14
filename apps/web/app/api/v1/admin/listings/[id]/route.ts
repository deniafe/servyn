import "server-only";
import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod/v4";
import { getDb, services, products, auditLog } from "@servyn/db";
import { eq } from "@servyn/db";
import { createLogger } from "@servyn/observability";
import { requireAdminApi } from "@/lib/admin-auth";
import { newUlid } from "@servyn/core";


const logger = createLogger({ service: "web", module: "api.admin.listings" });

const BodySchema = z.object({
  action: z.enum(["remove", "edit_requested"]),
  kind: z.enum(["service", "product"]),
  reason: z.string().min(1),
});

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const gate = await requireAdminApi("admin.listings.moderate");
  if (!gate.ok) return gate.response;
  const { session } = gate;

  const { id } = await params;
  const parsed = BodySchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: { code: "BAD_REQUEST", message: "action, kind, and reason are required" } },
      { status: 400 },
    );
  }

  const { action, kind, reason } = parsed.data;
  const actorId = session.identity.user.id;
  const db = getDb();
  // Map action to listing status
  const newStatus = action === "remove" ? "deleted" : "edit_requested";

  try {
    await db.transaction(async (tx) => {
      if (kind === "service") {
        await tx
          .update(services)
          .set({ listingStatus: newStatus, updatedAt: new Date() })
          .where(eq(services.id, id));
      } else {
        await tx
          .update(products)
          .set({ listingStatus: newStatus, updatedAt: new Date() })
          .where(eq(products.id, id));
      }

      await tx.insert(auditLog).values({
        id: newUlid(),
        actorId,
        action: `listing.${action}`,
        resourceType: kind,
        resourceId: id,
        metadata: { reason },
        at: Date.now(),
      });
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    logger.error("PATCH /api/v1/admin/listings/[id] failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Failed to moderate listing" } },
      { status: 500 },
    );
  }
}
