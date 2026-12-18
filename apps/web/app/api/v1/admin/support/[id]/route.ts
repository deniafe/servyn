import "server-only";
import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod/v4";
import { getDb } from "@servyn/db";
import { createAdminRepository } from "@servyn/domain-admin";
import { createLogger } from "@servyn/observability";
import { requireAdminApi } from "@/lib/admin-auth";
import { asSupportTicketId } from "@servyn/core";
import { SupportQueueSchema } from "@servyn/domain-admin";


const logger = createLogger({ service: "web", module: "api.admin.support.detail" });

const PatchBodySchema = z.object({
  action: z.enum(["assign_queue", "assign_admin", "add_note", "resolve"]),
  queue: SupportQueueSchema.optional(),
  assignedAdminId: z.string().nullable().optional(),
  note: z.string().optional(),
});

function maskEmailAddress(email: string | null): string | null {
  if (!email) return null;
  const [local, domain] = email.split("@");
  if (!local || !domain) return "***";
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***@${domain}`;
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const gate = await requireAdminApi("admin.support.read");
  if (!gate.ok) return gate.response;

  const { id } = await params;
  const unmask = req.nextUrl.searchParams.get("unmask") === "true";

  try {
    const repo = createAdminRepository(getDb());
    const ticket = await repo.findSupportTicketDetailById(asSupportTicketId(id));
    if (!ticket) {
      return NextResponse.json(
        { ok: false, error: { code: "NOT_FOUND", message: "Ticket not found" } },
        { status: 404 },
      );
    }
    if (unmask && ticket.reporterEmail) {
      await repo.insertAuditLogEntry({
        actorId: gate.session.identity.user.id,
        action: "admin.pii_access",
        resourceType: "support_ticket",
        resourceId: id,
        metadata: { field: "reporterEmail" },
        at: Date.now(),
      });
    }
    const serialized = {
      ...ticket,
      reporterEmail: unmask ? ticket.reporterEmail : maskEmailAddress(ticket.reporterEmail),
      emailMasked: !unmask,
      createdAt: ticket.createdAt instanceof Date ? ticket.createdAt.toISOString() : String(ticket.createdAt),
      updatedAt: ticket.updatedAt instanceof Date ? ticket.updatedAt.toISOString() : String(ticket.updatedAt),
    };
    return NextResponse.json({ ok: true, data: serialized });
  } catch (err) {
    logger.error("GET /api/v1/admin/support/[id] failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Failed" } },
      { status: 500 },
    );
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const gate = await requireAdminApi("admin.support.write");
  if (!gate.ok) return gate.response;
  const { session } = gate;

  const { id } = await params;
  const parsed = PatchBodySchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: { code: "BAD_REQUEST", message: "Invalid request body" } },
      { status: 400 },
    );
  }

  const { action, queue, assignedAdminId, note } = parsed.data;
  const actorId = session.identity.user.id;
  const repo = createAdminRepository(getDb());
  const ticketId = asSupportTicketId(id);

  try {
    if (action === "assign_queue" && queue) {
      await repo.assignSupportTicketQueue(ticketId, queue, actorId);
    } else if (action === "assign_admin") {
      if (assignedAdminId) {
        const assignees = await repo.listAdminAssignees();
        if (!assignees.some((a) => a.id === assignedAdminId)) {
          return NextResponse.json(
            { ok: false, error: { code: "BAD_REQUEST", message: "Selected assignee is not an active admin." } },
            { status: 400 },
          );
        }
      }
      await repo.assignSupportTicketAdmin(ticketId, assignedAdminId ?? null, actorId);
    } else if (action === "add_note" && note) {
      await repo.addSupportTicketNote(ticketId, actorId, note);
    } else if (action === "resolve") {
      await repo.updateSupportTicketState(ticketId, "resolved");
    } else {
      return NextResponse.json(
        { ok: false, error: { code: "BAD_REQUEST", message: "Invalid action or missing parameters" } },
        { status: 400 },
      );
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    logger.error("PATCH /api/v1/admin/support/[id] failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Failed to update ticket" } },
      { status: 500 },
    );
  }
}
