import "server-only";
import { and, asc, desc, eq, gt, gte, ilike, inArray, isNotNull, lt, lte, or, sql } from "drizzle-orm";
import { z } from "zod/v4";
import type { DbExecutor } from "@servyn/db";
import {
  supportTickets,
  exportJobs,
  auditLog,
  webhookEvents,
  feeConfig,
  policyVersions,
  users,
  customerProfiles,
  vendorProfiles,
  vendorInvitations,
  adminInvitations,
  bookings,
  payments,
  transfers,
  disputes,
  orders,
  products,
  reviews,
  services,
  categories,
  verifications,
  liveInvoices,
  type LiveInvoiceStatus,
  type SupportTicketRow,
  type NewSupportTicketRow,
  type ExportJobRow,
  type NewExportJobRow,
  type AuditLogRow,
  type NewAuditLogRow,
  type WebhookEventRow,
  type NewWebhookEventRow,
  type FeeConfigRow,
  type PolicyVersionRow,
} from "@servyn/db";
import type { FlaggedListingRow } from "./schema";
import {
  asSupportTicketId,
  asExportJobId,
  asAuditLogId,
  asWebhookEventId,
  asUserId,
  newUlid,
  type SupportTicketId,
  type ExportJobId,
  type AuditLogId,
  type WebhookEventId,
  type UserId,
} from "@servyn/core";
import {
  AdminRoleSchema,
  type AdminRole,
} from "@servyn/shared";
import {
  AuditLogMetadataSchema,
  FeeConfigSchema,
  InvitationStatusSchema,
  SlaConfigSchema,
  TicketNotesArraySchema,
  type AdminInvitationItem,
  type RecruitmentCategoryMixRow,
  type RecruitmentInvitationRow,
  type RecruitmentVendorStats,
  type SupportTicketState,
  type SupportQueue,
  type ExportJobKind,
  type ExportFormat,
  type ExportJobState,
  type AuditLogMetadata,
  type FeeConfigData,
  type SlaConfig,
  type SlaQueue,
  type TicketNote,
  type AdminVendorRow,
  type AdminVendorDetail,
  type AdminBookingRow,
  type AdminPaymentRow,
  type AdminOrderRow,
  type AdminUserRow,
  type AdminUserDetail,
  type AdminDailyTrendPoint,
  type AdminDashboardChartsData,
  type AdminOnboardingFunnelPoint,
  type AdminPaymentFlowPoint,
  type AdminQueueBacklogPoint,
} from "./schema";

function parseAdminRoleArray(raw: unknown): AdminRole[] {
  if (!Array.isArray(raw)) return [];
  const parsed: AdminRole[] = [];
  for (const item of raw) {
    const res = AdminRoleSchema.safeParse(item);
    if (res.success && !parsed.includes(res.data)) {
      parsed.push(res.data);
    }
  }
  return parsed;
}
import type {
  DisputeSlaBreachRow,
  ReconciliationStuckPayment,
  ReconciliationTransferRow,
} from "./reconciliation";

export interface SupportTicket {
  id: SupportTicketId;
  userId: UserId;
  subject: string;
  body: string | null;
  notes: TicketNote[];
  state: SupportTicketState;
  queue: SupportQueue;
  createdAt: Date;
  updatedAt: Date;
}

export interface ExportJob {
  id: ExportJobId;
  vendorId: UserId;
  kind: ExportJobKind;
  format: ExportFormat;
  state: ExportJobState;
  objectKey: string | null;
  rangeFrom: Date;
  rangeTo: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface AuditLogEntry {
  id: AuditLogId;
  actorId: UserId;
  actorEmail?: string | null;
  action: string;
  resourceType: string;
  resourceId: string;
  metadata: AuditLogMetadata | null;
  at: number; // epoch-ms
}

export interface WebhookEvent {
  id: WebhookEventId;
  provider: "stripe" | "clerk" | "inngest";
  eventId: string;
  type: string;
  state: "received" | "processing" | "processed" | "failed";
  payload: unknown;
  processedAt: Date | null;
  createdAt: Date;
}

export function mapSupportTicket(row: SupportTicketRow): SupportTicket {
  return {
    id: asSupportTicketId(row.id),
    userId: asUserId(row.userId),
    subject: row.subject,
    body: (row as unknown as { body?: string | null }).body ?? null,
    notes: TicketNotesArraySchema.catch([]).parse(
      (row as unknown as { notes?: unknown }).notes ?? [],
    ),
    state: row.state,
    queue: row.queue,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function mapExportJob(row: ExportJobRow): ExportJob {
  return {
    id: asExportJobId(row.id),
    vendorId: asUserId(row.vendorId),
    kind: row.kind,
    format: row.format,
    state: row.state,
    objectKey: row.objectKey ?? null,
    rangeFrom: row.rangeFrom,
    rangeTo: row.rangeTo,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function mapAuditLogEntry(row: AuditLogRow): AuditLogEntry {
  return {
    id: asAuditLogId(row.id),
    actorId: asUserId(row.actorId),
    action: row.action,
    resourceType: row.resourceType,
    resourceId: row.resourceId,
    metadata:
      row.metadata !== null && row.metadata !== undefined
        ? AuditLogMetadataSchema.parse(row.metadata)
        : null,
    at: row.at,
  };
}

export function mapWebhookEvent(row: WebhookEventRow): WebhookEvent {
  return {
    id: asWebhookEventId(row.id),
    provider: row.provider,
    eventId: row.eventId,
    type: row.type,
    state: row.state,
    payload: row.payload,
    processedAt: row.processedAt ?? null,
    createdAt: row.createdAt,
  };
}

function mapLiveInvoiceToPaymentState(status: LiveInvoiceStatus): string {
  switch (status) {
    case "sent":
      return "requires_payment";
    case "paid_held":
      return "held";
    case "delivered":
      return "releasable";
    case "disputed":
      return "disputed";
    case "released":
      return "released";
    case "refunded":
      return "refunded";
  }
}

function liveInvoiceStatusesForPaymentState(state: string): LiveInvoiceStatus[] {
  switch (state) {
    case "requires_payment":
      return ["sent"];
    case "held":
      return ["paid_held"];
    case "releasable":
      return ["delivered"];
    case "disputed":
      return ["disputed"];
    case "released":
      return ["released"];
    case "refunded":
      return ["refunded"];
    default:
      return [];
  }
}

function mapLiveInvoiceToBookingStatus(status: LiveInvoiceStatus): string {
  switch (status) {
    case "sent":
      return "requested";
    case "paid_held":
      return "confirmed";
    case "delivered":
    case "released":
      return "completed";
    case "disputed":
      return "under_review";
    case "refunded":
      return "cancelled";
  }
}

function liveInvoiceStatusesForBookingStatus(status: string): LiveInvoiceStatus[] {
  switch (status) {
    case "requested":
      return ["sent"];
    case "confirmed":
      return ["paid_held"];
    case "completed":
      return ["delivered", "released"];
    case "under_review":
      return ["disputed"];
    case "cancelled":
      return ["refunded"];
    default:
      return [];
  }
}

function mapLiveInvoiceToOrderStatus(status: LiveInvoiceStatus): string {
  switch (status) {
    case "sent":
      return "pending";
    case "paid_held":
      return "confirmed";
    case "delivered":
    case "released":
      return "delivered";
    case "disputed":
      return "disputed";
    case "refunded":
      return "cancelled";
  }
}

function liveInvoiceStatusesForOrderStatus(status: string): LiveInvoiceStatus[] {
  switch (status) {
    case "pending":
      return ["sent"];
    case "confirmed":
      return ["paid_held"];
    case "delivered":
      return ["delivered", "released"];
    case "disputed":
      return ["disputed"];
    case "cancelled":
      return ["refunded"];
    default:
      return [];
  }
}

export function createAdminRepository(executor: DbExecutor) {
  return {
    // ── Support tickets ─────────────────────────────────────────────────────

    async insertSupportTicket(data: Omit<NewSupportTicketRow, "id">): Promise<SupportTicket> {
      const id = newUlid();
      const [row] = await executor
        .insert(supportTickets)
        .values({ ...data, id })
        .returning();
      if (!row) throw new Error("Insert support ticket returned no row");
      return mapSupportTicket(row);
    },

    async findSupportTicketById(id: SupportTicketId): Promise<SupportTicket | null> {
      const [row] = await executor
        .select()
        .from(supportTickets)
        .where(eq(supportTickets.id, id))
        .limit(1);
      return row ? mapSupportTicket(row) : null;
    },

    async findSupportTicketDetailById(
      id: SupportTicketId,
    ): Promise<(SupportTicket & { assignedAdminId: string | null; reporterEmail: string | null }) | null> {
      const [row] = await executor
        .select({
          ticket: supportTickets,
          reporterEmail: users.email,
          reporterStatus: users.status,
        })
        .from(supportTickets)
        .leftJoin(users, eq(supportTickets.userId, users.id))
        .where(eq(supportTickets.id, id))
        .limit(1);
      if (!row) return null;
      return {
        ...mapSupportTicket(row.ticket),
        assignedAdminId: row.ticket.assignedAdminId ?? null,
        reporterEmail:
          row.reporterStatus === "deleted" ? null : (row.reporterEmail ?? null),
      };
    },

    async assignSupportTicketAdmin(
      id: SupportTicketId,
      assignedAdminId: string | null,
      actorId: string,
    ): Promise<SupportTicket> {
      const nextFallbackState = assignedAdminId ? "in_progress" : "open";
      const [row] = await executor
        .update(supportTickets)
        .set({
          assignedAdminId,
          state: sql`CASE WHEN ${supportTickets.state} = 'resolved' THEN 'resolved' ELSE ${nextFallbackState} END`,
          updatedAt: new Date(),
        })
        .where(eq(supportTickets.id, id))
        .returning();
      if (!row) throw new Error("Support ticket update returned no row");
      await executor.insert(auditLog).values({
        id: newUlid(),
        actorId,
        action: "support.assign_admin",
        resourceType: "support_ticket",
        resourceId: id,
        metadata: { assignedAdminId },
        at: Date.now(),
      });
      return mapSupportTicket(row);
    },

    async listAdminAssignees(): Promise<Array<{ id: string; email: string }>> {
      return executor
        .select({ id: users.id, email: users.email })
        .from(users)
        .where(and(eq(users.isAdmin, true), eq(users.status, "active")))
        .orderBy(users.email);
    },

    async updateSupportTicketState(
      id: SupportTicketId,
      state: SupportTicketState,
    ): Promise<SupportTicket> {
      const [row] = await executor
        .update(supportTickets)
        .set({ state, updatedAt: new Date() })
        .where(eq(supportTickets.id, id))
        .returning();
      if (!row) throw new Error("Support ticket update returned no row");
      return mapSupportTicket(row);
    },

    async findSupportTicketsForAdmin(filter: {
      queue?: SupportQueue;
      state?: SupportTicketState;
      cursor?: string;
      limit?: number;
    }): Promise<SupportTicket[]> {
      const lim = filter.limit ?? 50;
      const rows = await executor
        .select()
        .from(supportTickets)
        .where(
          and(
            filter.queue ? eq(supportTickets.queue, filter.queue) : undefined,
            filter.state ? eq(supportTickets.state, filter.state) : undefined,
            filter.cursor ? lt(supportTickets.id, filter.cursor) : undefined,
          ),
        )
        .orderBy(desc(supportTickets.createdAt))
        .limit(lim);
      return rows.map(mapSupportTicket);
    },

    async addSupportTicketNote(
      id: SupportTicketId,
      adminId: string,
      text: string,
    ): Promise<SupportTicket> {
      const [existing] = await executor
        .select()
        .from(supportTickets)
        .where(eq(supportTickets.id, id))
        .limit(1);
      if (!existing) throw new Error("Support ticket not found");

      const currentNotes = TicketNotesArraySchema.catch([]).parse(
        (existing as unknown as { notes?: unknown }).notes ?? [],
      );
      const newNote: TicketNote = {
        id: newUlid(),
        adminId,
        text,
        createdAt: new Date().toISOString(),
      };
      const updatedNotes = [...currentNotes, newNote];

      const [row] = await executor
        .update(supportTickets)
        // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-assertion
        .set({ notes: updatedNotes as unknown, updatedAt: new Date() })
        .where(eq(supportTickets.id, id))
        .returning();
      if (!row) throw new Error("Support ticket update returned no row");
      return mapSupportTicket(row);
    },

    async assignSupportTicketQueue(
      id: SupportTicketId,
      queue: SupportQueue,
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      _adminId?: string,
    ): Promise<SupportTicket> {
      const [row] = await executor
        .update(supportTickets)
        .set({ queue, state: "in_progress", updatedAt: new Date() })
        .where(eq(supportTickets.id, id))
        .returning();
      if (!row) throw new Error("Support ticket update returned no row");
      return mapSupportTicket(row);
    },

    // ── Export jobs ─────────────────────────────────────────────────────────

    async insertExportJob(data: Omit<NewExportJobRow, "id">): Promise<ExportJob> {
      const id = newUlid();
      const [row] = await executor
        .insert(exportJobs)
        .values({ ...data, id })
        .returning();
      if (!row) throw new Error("Insert export job returned no row");
      return mapExportJob(row);
    },

    async updateExportJobState(
      id: ExportJobId,
      state: ExportJobState,
      objectKey?: string,
    ): Promise<ExportJob> {
      const [row] = await executor
        .update(exportJobs)
        .set({ state, objectKey: objectKey ?? undefined, updatedAt: new Date() })
        .where(eq(exportJobs.id, id))
        .returning();
      if (!row) throw new Error("Export job update returned no row");
      return mapExportJob(row);
    },

    async findExportJobsByVendorId(vendorId: UserId): Promise<ExportJob[]> {
      const rows = await executor
        .select()
        .from(exportJobs)
        .where(eq(exportJobs.vendorId, vendorId))
        .orderBy(desc(exportJobs.createdAt))
        .limit(50);
      return rows.map(mapExportJob);
    },

    async findExportJobsForAdmin(filter: { kind?: ExportJobKind; limit?: number }): Promise<ExportJob[]> {
      const lim = filter.limit ?? 50;
      const rows = await executor
        .select()
        .from(exportJobs)
        .where(filter.kind ? eq(exportJobs.kind, filter.kind) : undefined)
        .orderBy(desc(exportJobs.createdAt))
        .limit(lim);
      return rows.map(mapExportJob);
    },

    // ── Audit log (append-only) ─────────────────────────────────────────────

    async insertAuditLogEntry(
      data: Omit<NewAuditLogRow, "id" | "metadata"> & { metadata?: AuditLogMetadata },
    ): Promise<AuditLogEntry> {
      const id = newUlid();
      const [row] = await executor
        .insert(auditLog)
        .values({
          ...data,
          id,
          metadata: data.metadata ?? null,
        })
        .returning();
      if (!row) throw new Error("Insert audit log entry returned no row");
      return mapAuditLogEntry(row);
    },

    async findAuditLogByResource(
      resourceType: string,
      resourceId: string,
    ): Promise<AuditLogEntry[]> {
      const rows = await executor
        .select()
        .from(auditLog)
        .where(and(eq(auditLog.resourceType, resourceType), eq(auditLog.resourceId, resourceId)))
        .orderBy(desc(auditLog.at))
        .limit(100);
      return rows.map(mapAuditLogEntry);
    },

    async findAuditLogPaginated(filter: {
      resourceType?: string;
      actorEmail?: string;
      fromMs?: number;
      toMs?: number;
      cursor?: number;
      limit?: number;
    }): Promise<{ entries: AuditLogEntry[]; nextCursor: number | null }> {
      const lim = (filter.limit ?? 50) + 1;
      const rows = await executor
        .select({
          entry: auditLog,
          actorEmail: users.email,
        })
        .from(auditLog)
        .leftJoin(users, eq(auditLog.actorId, users.id))
        .where(
          and(
            filter.resourceType ? eq(auditLog.resourceType, filter.resourceType) : undefined,
            filter.actorEmail ? ilike(users.email, `%${filter.actorEmail}%`) : undefined,
            filter.fromMs !== undefined ? gte(auditLog.at, filter.fromMs) : undefined,
            filter.toMs !== undefined ? lte(auditLog.at, filter.toMs) : undefined,
            filter.cursor ? lt(auditLog.at, filter.cursor) : undefined,
          ),
        )
        .orderBy(desc(auditLog.at))
        .limit(lim);
      const hasMore = rows.length === lim;
      const sliced = hasMore ? rows.slice(0, -1) : rows;
      const entries = sliced.map((r) => ({
        ...mapAuditLogEntry(r.entry),
        actorEmail: r.actorEmail ?? null,
      }));
      const nextCursor = hasMore ? (entries[entries.length - 1]?.at ?? null) : null;
      return { entries, nextCursor };
    },

    // ── Webhook events (dedupe helper) ───────────────────────────────────────

    async upsertWebhookEvent(
      data: Omit<NewWebhookEventRow, "id">,
    ): Promise<{ event: WebhookEvent; alreadyProcessed: boolean }> {
      const id = newUlid();
      const [inserted] = await executor
        .insert(webhookEvents)
        .values({ ...data, id })
        .onConflictDoNothing({
          target: [webhookEvents.provider, webhookEvents.eventId],
        })
        .returning();

      if (inserted) {
        return { event: mapWebhookEvent(inserted), alreadyProcessed: false };
      }

      const [existing] = await executor
        .select()
        .from(webhookEvents)
        .where(
          and(eq(webhookEvents.provider, data.provider), eq(webhookEvents.eventId, data.eventId)),
        )
        .limit(1);

      if (!existing) {
        throw new Error("Webhook event conflict occurred but existing row was not found");
      }

      return {
        event: mapWebhookEvent(existing),
        alreadyProcessed: existing.state === "processed",
      };
    },

    async updateWebhookEventState(
      id: WebhookEventId,
      state: "processing" | "processed" | "failed",
      processedAt?: Date,
    ): Promise<WebhookEvent> {
      const [row] = await executor
        .update(webhookEvents)
        .set({ state, processedAt: processedAt ?? undefined })
        .where(eq(webhookEvents.id, id))
        .returning();
      if (!row) throw new Error("Webhook event update returned no row");
      return mapWebhookEvent(row);
    },

    async findWebhookEventsForAdmin(filter: {
      provider?: string;
      state?: string;
      limit?: number;
    }): Promise<WebhookEvent[]> {
      const lim = filter.limit ?? 100;
      const rows = await executor
        .select()
        .from(webhookEvents)
        .where(
          and(
            filter.provider ? eq(webhookEvents.provider, filter.provider as "stripe" | "clerk" | "inngest") : undefined,
            filter.state ? eq(webhookEvents.state, filter.state as "received" | "processing" | "processed" | "failed") : undefined,
          ),
        )
        .orderBy(desc(webhookEvents.createdAt))
        .limit(lim);
      return rows.map(mapWebhookEvent);
    },

    // ── Fee config ───────────────────────────────────────────────────────────

    async getFeeConfig(): Promise<FeeConfigData | null> {
      const [row] = await executor
        .select()
        .from(feeConfig)
        .where(eq(feeConfig.id, "singleton"))
        .limit(1);
      if (!row) return null;
      return FeeConfigSchema.parse({
        model: row.model,
        pctBps: row.pctBps,
        sellerOnboardingMode: row.sellerOnboardingMode ?? "open",
      });
    },

    async upsertFeeConfig(
      config: FeeConfigData,
      adminId: string,
    ): Promise<FeeConfigRow> {
      const [row] = await executor
        .insert(feeConfig)
        .values({
          id: "singleton",
          model: config.model,
          pctBps: config.pctBps,
          sellerOnboardingMode: config.sellerOnboardingMode ?? "open",
          updatedBy: adminId,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: [feeConfig.id],
          set: {
            model: config.model,
            pctBps: config.pctBps,
            sellerOnboardingMode: config.sellerOnboardingMode ?? "open",
            updatedBy: adminId,
            updatedAt: new Date(),
          },
        })
        .returning();
      if (!row) throw new Error("Upsert fee_config returned no row");
      return row;
    },

    // ── Policy versions ──────────────────────────────────────────────────────

    async findPolicyVersions(limit = 20): Promise<PolicyVersionRow[]> {
      return executor
        .select()
        .from(policyVersions)
        .orderBy(desc(policyVersions.createdAt))
        .limit(limit);
    },

    async insertPolicyVersion(
      payload: Record<string, unknown>,
      effectiveDate: Date,
      adminId?: string,
    ): Promise<PolicyVersionRow> {
      const id = newUlid();
      const version = `v${Date.now()}`;
      const requireReacceptance = Boolean(payload["requireReacceptance"]);
      const [row] = await executor
        .insert(policyVersions)
        .values({
          id,
          version,
          cancellationRules: payload["cancellationRules"] ?? {
            vendorCancelPct: 100,
            customerMoreThan48hPct: 100,
            customer24to48hPct: 50,
            customerLess24hPct: 0,
          },
          refundRules: payload["refundRules"] ?? {
            noShowRefundPct: 0,
          },
          requireReacceptance,
          effectiveFrom: effectiveDate,
          createdAt: new Date(),
        })
        .returning();
      if (!row) throw new Error("Insert policy version returned no row");

      if (adminId) {
        await executor.insert(auditLog).values({
          id: newUlid(),
          actorId: adminId,
          action: "policy_version.create",
          resourceType: "policy_version",
          resourceId: id,
          metadata: {
            version,
            effectiveFrom: effectiveDate.toISOString(),
            requireReacceptance,
          },
          at: Date.now(),
        });
      }

      return row;
    },

    // ── SLA config (stored as audit_log entries) ─────────────────────────────

    async getSlaConfig(): Promise<SlaConfig | null> {
      const rows = await executor
        .select()
        .from(auditLog)
        .where(
          and(eq(auditLog.resourceType, "sla_config"), eq(auditLog.resourceId, "current")),
        )
        .orderBy(desc(auditLog.at))
        .limit(1);
      const latest = rows[0];
      if (!latest?.metadata) return null;
      const meta = latest.metadata as Record<string, unknown>;
      return SlaConfigSchema.catch([]).parse(meta["config"]);
    },

    async upsertSlaConfig(config: SlaConfig, adminId: string): Promise<void> {
      const id = newUlid();
      await executor.insert(auditLog).values({
        id,
        actorId: adminId,
        action: "sla_config.update",
        resourceType: "sla_config",
        resourceId: "current",
        metadata: { config },
        at: Date.now(),
      });
    },

    // ── Vendor management ────────────────────────────────────────────────────

    async findVendorsForAdmin(filter: {
      status?: "all" | "pending" | "suspended";
      q?: string;
      cursor?: string;
      limit?: number;
    }): Promise<AdminVendorRow[]> {
      const lim = filter.limit ?? 50;

      const rows = await executor
        .select({
          id: vendorProfiles.id,
          userId: vendorProfiles.userId,
          businessName: vendorProfiles.businessName,
          slug: vendorProfiles.slug,
          ownerEmail: users.email,
          verificationStatus: vendorProfiles.verificationStatus,
          isSeller: vendorProfiles.isSeller,
          stripeAccountId: vendorProfiles.stripeAccountId,
          userStatus: users.status,
          joinedAt: vendorProfiles.createdAt,
          serviceCount: sql<number>`(SELECT COUNT(*) FROM services WHERE services.vendor_id = ${vendorProfiles.id})`,
          bookingCount: sql<number>`(SELECT COUNT(*) FROM bookings WHERE bookings.vendor_id = ${vendorProfiles.id})`,
        })
        .from(vendorProfiles)
        .innerJoin(users, eq(vendorProfiles.userId, users.id))
        .where(
          and(
            filter.status === "pending"
              ? eq(vendorProfiles.verificationStatus, "pending")
              : filter.status === "suspended"
                ? eq(users.status, "suspended")
                : undefined,
            filter.q
              ? or(
                  ilike(vendorProfiles.businessName, `%${filter.q}%`),
                  ilike(users.email, `%${filter.q}%`),
                )
              : undefined,
            filter.cursor ? gt(vendorProfiles.id, filter.cursor) : undefined,
          ),
        )
        .orderBy(asc(vendorProfiles.createdAt))
        .limit(lim);

      return rows.map((r) => ({
        id: r.id,
        userId: r.userId,
        businessName: r.businessName,
        slug: r.slug,
        ownerEmail: r.ownerEmail,
        verificationStatus: r.verificationStatus,
        listingCount: Number(r.serviceCount),
        bookingCount: Number(r.bookingCount),
        joinedAt: r.joinedAt,
        isSuspended: r.userStatus === "suspended",
        isSeller: r.isSeller,
        stripeAccountId: r.stripeAccountId ?? null,
      }));
    },

    async findVendorDetailForAdmin(vendorId: string): Promise<AdminVendorDetail | null> {
      const [row] = await executor
        .select({
          id: vendorProfiles.id,
          userId: vendorProfiles.userId,
          businessName: vendorProfiles.businessName,
          slug: vendorProfiles.slug,
          description: vendorProfiles.description,
          ownerEmail: users.email,
          verificationStatus: vendorProfiles.verificationStatus,
          stripeAccountId: vendorProfiles.stripeAccountId,
          isSeller: vendorProfiles.isSeller,
          userStatus: users.status,
          joinedAt: vendorProfiles.createdAt,
          bookingCount: sql<number>`(SELECT COUNT(*) FROM bookings WHERE bookings.vendor_id = ${vendorProfiles.id})`,
          earningsMinor: sql<number>`COALESCE((SELECT SUM(p.amount_minor) FROM payments p WHERE p.state = 'released' AND p.booking_id IN (SELECT id FROM bookings WHERE vendor_id = ${vendorProfiles.id})), 0)`,
        })
        .from(vendorProfiles)
        .innerJoin(users, eq(vendorProfiles.userId, users.id))
        .where(eq(vendorProfiles.id, vendorId))
        .limit(1);

      if (!row) return null;

      const serviceRows = await executor
        .select({
          id: services.id,
          title: services.title,
          slug: services.slug,
          categoryName: categories.name,
          priceMinor: services.priceMinor,
          bookingModel: services.bookingModel,
          listingStatus: services.listingStatus,
          createdAt: services.createdAt,
        })
        .from(services)
        .leftJoin(categories, eq(services.categoryId, categories.id))
        .where(eq(services.vendorId, vendorId))
        .orderBy(desc(services.createdAt));

      return {
        id: row.id,
        userId: row.userId,
        businessName: row.businessName,
        slug: row.slug,
        description: row.description ?? null,
        ownerEmail: row.ownerEmail,
        verificationStatus: row.verificationStatus,
        stripeAccountId: row.stripeAccountId ?? null,
        isSeller: row.isSeller,
        isSuspended: row.userStatus === "suspended",
        bookingCount: Number(row.bookingCount),
        earningsMinor: Number(row.earningsMinor),
        joinedAt: row.joinedAt,
        services: serviceRows.map((s) => ({
          id: s.id,
          title: s.title,
          slug: s.slug,
          categoryName: s.categoryName ?? null,
          priceMinor: s.priceMinor,
          bookingModel: s.bookingModel,
          listingStatus: s.listingStatus,
          createdAt: s.createdAt,
        })),
      };
    },

    async suspendVendor(
      vendorId: string,
      actorId: string,
      reason: string,
      note: string,
    ): Promise<void> {
      const [vp] = await executor
        .select({ userId: vendorProfiles.userId })
        .from(vendorProfiles)
        .where(eq(vendorProfiles.id, vendorId))
        .limit(1);
      if (!vp) throw new Error("Vendor not found");

      await executor.transaction(async (tx) => {
        await tx
          .update(users)
          .set({ status: "suspended", updatedAt: new Date() })
          .where(eq(users.id, vp.userId));
        await tx.insert(auditLog).values({
          id: newUlid(),
          actorId,
          action: "vendor.suspend",
          resourceType: "vendor",
          resourceId: vendorId,
          metadata: { reason, note },
          at: Date.now(),
        });
      });
    },

    async reinstateVendor(vendorId: string, actorId: string): Promise<void> {
      const [vp] = await executor
        .select({
          userId: vendorProfiles.userId,
          verificationStatus: vendorProfiles.verificationStatus,
        })
        .from(vendorProfiles)
        .where(eq(vendorProfiles.id, vendorId))
        .limit(1);
      if (!vp) throw new Error("Vendor not found");

      const [approvedVerification] = await executor
        .select({ id: verifications.id })
        .from(verifications)
        .where(and(eq(verifications.vendorId, vendorId), eq(verifications.state, "verified")))
        .limit(1);

      const restoredVerificationStatus =
        (vp.verificationStatus === "rejected" || vp.verificationStatus === "unverified") &&
        approvedVerification
          ? "verified"
          : vp.verificationStatus;

      await executor.transaction(async (tx) => {
        await tx
          .update(users)
          .set({ status: "active", updatedAt: new Date() })
          .where(eq(users.id, vp.userId));
        if (restoredVerificationStatus !== vp.verificationStatus) {
          await tx
            .update(vendorProfiles)
            .set({ verificationStatus: restoredVerificationStatus, updatedAt: new Date() })
            .where(eq(vendorProfiles.id, vendorId));
        }
        await tx.insert(auditLog).values({
          id: newUlid(),
          actorId,
          action: "vendor.reinstate",
          resourceType: "vendor",
          resourceId: vendorId,
          metadata: null,
          at: Date.now(),
        });
      });
    },

    // ── Listing moderation ───────────────────────────────────────────────────

    async flagListing(
      listingId: string,
      kind: "service" | "product",
      actorId: string,
      reason: string,
    ): Promise<void> {
      await executor.transaction(async (tx) => {
        if (kind === "service") {
          await tx
            .update(services)
            .set({ listingStatus: "flagged", updatedAt: new Date() })
            .where(eq(services.id, listingId));
        } else {
          await tx
            .update(products)
            .set({ listingStatus: "flagged", updatedAt: new Date() })
            .where(eq(products.id, listingId));
        }
        await tx.insert(auditLog).values({
          id: newUlid(),
          actorId,
          action: "listing.flag",
          resourceType: kind,
          resourceId: listingId,
          metadata: { reason },
          at: Date.now(),
        });
      });
    },

    async flagReportedListing(listingId: string): Promise<"service" | "product" | null> {
      const updatedServices = await executor
        .update(services)
        .set({ listingStatus: "flagged", updatedAt: new Date() })
        .where(and(eq(services.id, listingId), inArray(services.listingStatus, ["active", "paused", "draft"])))
        .returning({ id: services.id });
      if (updatedServices.length > 0) return "service";

      const updatedProducts = await executor
        .update(products)
        .set({ listingStatus: "flagged", updatedAt: new Date() })
        .where(and(eq(products.id, listingId), inArray(products.listingStatus, ["active", "paused", "draft"])))
        .returning({ id: products.id });
      if (updatedProducts.length > 0) return "product";

      return null;
    },

    async moderateListing(
      listingId: string,
      newStatus: "deleted" | "edit_requested",
      actorId: string,
      reason: string,
    ): Promise<void> {
      await executor.transaction(async (tx) => {
        const updatedServices = await tx
          .update(services)
          .set({ listingStatus: newStatus, updatedAt: new Date() })
          .where(eq(services.id, listingId))
          .returning({ id: services.id });
        let resourceType: "service" | "product" = "service";
        if (updatedServices.length === 0) {
          await tx
            .update(products)
            .set({ listingStatus: newStatus, updatedAt: new Date() })
            .where(eq(products.id, listingId));
          resourceType = "product";
        }
        await tx.insert(auditLog).values({
          id: newUlid(),
          actorId,
          action: `listing.${newStatus}`,
          resourceType,
          resourceId: listingId,
          metadata: { reason },
          at: Date.now(),
        });
      });
    },

    // ── Booking oversight ────────────────────────────────────────────────────

    async findBookingsForAdmin(filter: {
      status?: string;
      q?: string;
      cursor?: string;
      limit?: number;
    }): Promise<AdminBookingRow[]> {
      const lim = filter.limit ?? 50;
      const rows = await executor
        .select({
          id: bookings.id,
          serviceTitle: services.title,
          vendorName: vendorProfiles.businessName,
          customerEmail: users.email,
          status: bookings.status,
          bookedAt: bookings.createdAt,
          amountMinor: bookings.grossPriceMinor,
          paymentState: sql<string | null>`(SELECT state FROM payments WHERE booking_id = ${bookings.id} LIMIT 1)`,
        })
        .from(bookings)
        .innerJoin(services, eq(bookings.serviceId, services.id))
        .innerJoin(vendorProfiles, eq(bookings.vendorId, vendorProfiles.id))
        .innerJoin(users, eq(bookings.customerId, users.id))
        .where(
          and(
            filter.status ? eq(bookings.status, filter.status as "confirmed") : undefined,
            filter.q
              ? or(
                  ilike(vendorProfiles.businessName, `%${filter.q}%`),
                  ilike(users.email, `%${filter.q}%`),
                  ilike(bookings.id, `%${filter.q}%`),
                )
              : undefined,
            filter.cursor ? lt(bookings.id, filter.cursor) : undefined,
          ),
        )
        .orderBy(desc(bookings.createdAt))
        .limit(lim);

      const canonical: AdminBookingRow[] = rows.map((r) => ({
        id: r.id,
        serviceTitle: r.serviceTitle,
        vendorName: r.vendorName,
        customerEmail: r.customerEmail,
        status: r.status,
        paymentState: r.paymentState ?? null,
        bookedAt: r.bookedAt,
        amountMinor: r.amountMinor,
      }));

      const liveStatuses = filter.status
        ? liveInvoiceStatusesForBookingStatus(filter.status)
        : undefined;
      if (liveStatuses && liveStatuses.length === 0) {
        return canonical;
      }

      const liveRows = await executor
        .select({
          id: liveInvoices.id,
          refId: liveInvoices.refId,
          title: liveInvoices.title,
          providerName: liveInvoices.providerName,
          customerEmail: users.email,
          status: liveInvoices.status,
          paidAt: liveInvoices.paidAt,
          createdAt: liveInvoices.createdAt,
          totalMinor: liveInvoices.totalMinor,
        })
        .from(liveInvoices)
        .innerJoin(users, eq(liveInvoices.customerUserId, users.id))
        .where(
          and(
            eq(liveInvoices.kind, "service"),
            liveStatuses ? inArray(liveInvoices.status, liveStatuses) : undefined,
            filter.q
              ? or(
                  ilike(liveInvoices.providerName, `%${filter.q}%`),
                  ilike(users.email, `%${filter.q}%`),
                  ilike(liveInvoices.refId, `%${filter.q}%`),
                  ilike(liveInvoices.id, `%${filter.q}%`),
                  ilike(liveInvoices.title, `%${filter.q}%`),
                )
              : undefined,
          ),
        )
        .orderBy(desc(liveInvoices.createdAt))
        .limit(lim);

      const bridged: AdminBookingRow[] = liveRows.map((r) => ({
        id: r.refId,
        serviceTitle: r.title,
        vendorName: r.providerName,
        customerEmail: r.customerEmail,
        status: mapLiveInvoiceToBookingStatus(r.status),
        paymentState: mapLiveInvoiceToPaymentState(r.status),
        bookedAt: r.paidAt ?? r.createdAt,
        amountMinor: r.totalMinor,
      }));

      return [...canonical, ...bridged]
        .sort((a, b) => b.bookedAt.getTime() - a.bookedAt.getTime())
        .slice(0, lim);
    },

    // ── Payments console ─────────────────────────────────────────────────────

    async findPaymentsForAdmin(filter: {
      state?: string;
      cursor?: string;
      limit?: number;
    }): Promise<AdminPaymentRow[]> {
      const lim = filter.limit ?? 50;
      const rows = await executor
        .select({
          id: payments.id,
          bookingId: payments.bookingId,
          orderId: payments.orderId,
          amountMinor: payments.amountMinor,
          state: payments.state,
          autoReleaseAt: payments.autoReleaseAt,
          createdAt: payments.createdAt,
          stripePaymentIntentId: payments.stripePaymentIntentId,
          vendorName: sql<string>`COALESCE(
            (SELECT vp.business_name FROM vendor_profiles vp
              INNER JOIN bookings b ON b.vendor_id = vp.id
              WHERE b.id = ${payments.bookingId} LIMIT 1),
            (SELECT vp.business_name FROM vendor_profiles vp
              INNER JOIN orders o ON o.seller_id = vp.user_id
              WHERE o.id = ${payments.orderId} LIMIT 1),
            'Unknown'
          )`,
        })
        .from(payments)
        .where(
          and(
            filter.state ? eq(payments.state, filter.state as "held") : undefined,
            filter.cursor ? lt(payments.id, filter.cursor) : undefined,
          ),
        )
        .orderBy(desc(payments.createdAt))
        .limit(lim);

      const canonical: AdminPaymentRow[] = rows.map((r) => ({
        id: r.id,
        bookingId: r.bookingId ?? null,
        orderId: r.orderId ?? null,
        amountMinor: r.amountMinor,
        state: r.state,
        vendorName: r.vendorName,
        autoReleaseAt: r.autoReleaseAt ?? null,
        createdAt: r.createdAt,
        stripePaymentIntentId: r.stripePaymentIntentId ?? null,
      }));

      const liveStatuses: LiveInvoiceStatus[] = filter.state
        ? liveInvoiceStatusesForPaymentState(filter.state)
        : ["paid_held", "delivered", "disputed", "released", "refunded"];
      if (liveStatuses.length === 0) {
        return canonical;
      }

      const liveRows = await executor
        .select({
          id: liveInvoices.id,
          refId: liveInvoices.refId,
          kind: liveInvoices.kind,
          totalMinor: liveInvoices.totalMinor,
          status: liveInvoices.status,
          providerName: liveInvoices.providerName,
          autoReleaseAt: liveInvoices.autoReleaseAt,
          paidAt: liveInvoices.paidAt,
          createdAt: liveInvoices.createdAt,
          stripeSessionId: liveInvoices.stripeSessionId,
        })
        .from(liveInvoices)
        .where(inArray(liveInvoices.status, liveStatuses))
        .orderBy(desc(liveInvoices.createdAt))
        .limit(lim);

      const bridged: AdminPaymentRow[] = liveRows.map((inv) => ({
        id: inv.id,
        bookingId: inv.kind === "service" ? inv.refId : null,
        orderId: inv.kind === "product" ? inv.refId : null,
        amountMinor: inv.totalMinor,
        state: mapLiveInvoiceToPaymentState(inv.status),
        vendorName: inv.providerName,
        autoReleaseAt: inv.autoReleaseAt ?? null,
        createdAt: inv.paidAt ?? inv.createdAt,
        stripePaymentIntentId: inv.stripeSessionId ?? null,
      }));

      return [...canonical, ...bridged]
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .slice(0, lim);
    },

    // ── Reconciliation helpers (U30) ─────────────────────────────────────────

    /**
     * Returns payments stuck in a non-terminal state beyond the expected window,
     * payments in `error` state, and `released` payments missing a `Transfer` row.
     *
     * - `processing` with `updated_at` >1h ago → Stripe webhook may have been missed
     * - `error` → payment entered an explicit error state
     * - `held` with `auto_release_at` >1h in the past → auto-release timer overdue
     * - `releasable` (booking) with `COALESCE(releasable_at, updated_at)` >1h ago → transfer failed/stalled
     * - `releasable` (order) with `COALESCE(releasable_at, updated_at)` >169h ago (7d + 1h grace) → order transfer stalled
     * - `released` with `COALESCE(released_at, updated_at)` >1h ago and no `transfers` row → missing transfer record
     */
    async findStuckPaymentsForReconciliation(): Promise<ReconciliationStuckPayment[]> {
      const now = Date.now();
      const oneHourAgo = new Date(now - 60 * 60 * 1000);
      const orderReleasableCutoff = new Date(now - 169 * 60 * 60 * 1000);

      const rows = await executor
        .select({
          id: payments.id,
          bookingId: payments.bookingId,
          orderId: payments.orderId,
          amountMinor: payments.amountMinor,
          state: payments.state,
          autoReleaseAt: payments.autoReleaseAt,
          createdAt: payments.createdAt,
          stripePaymentIntentId: payments.stripePaymentIntentId,
          vendorName: sql<string>`COALESCE(
            (SELECT vp.business_name FROM vendor_profiles vp
              INNER JOIN bookings b ON b.vendor_id = vp.id
              WHERE b.id = ${payments.bookingId} LIMIT 1),
            (SELECT vp.business_name FROM vendor_profiles vp
              INNER JOIN orders o ON o.seller_id = vp.user_id
              WHERE o.id = ${payments.orderId} LIMIT 1),
            'Unknown'
          )`,
          hasTransfer: sql<boolean>`EXISTS (SELECT 1 FROM transfers t WHERE t.payment_id = ${payments.id})`,
        })
        .from(payments)
        .where(
          or(
            and(
              eq(payments.state, "processing"),
              lt(payments.updatedAt, oneHourAgo),
            ),
            eq(payments.state, "error"),
            and(
              eq(payments.state, "held"),
              isNotNull(payments.autoReleaseAt),
              lt(payments.autoReleaseAt, oneHourAgo),
            ),
            and(
              eq(payments.state, "releasable"),
              isNotNull(payments.bookingId),
              sql`COALESCE(${payments.releasableAt}, ${payments.updatedAt}) < ${oneHourAgo}`,
            ),
            and(
              eq(payments.state, "releasable"),
              isNotNull(payments.orderId),
              sql`COALESCE(${payments.releasableAt}, ${payments.updatedAt}) < ${orderReleasableCutoff}`,
            ),
            and(
              eq(payments.state, "released"),
              sql`COALESCE(${payments.releasedAt}, ${payments.updatedAt}) < ${oneHourAgo}`,
              sql`NOT EXISTS (SELECT 1 FROM transfers t WHERE t.payment_id = ${payments.id})`,
            ),
          ),
        )
        .orderBy(asc(payments.createdAt))
        .limit(200);

      return rows.map((r) => ({
        id: r.id,
        bookingId: r.bookingId ?? null,
        orderId: r.orderId ?? null,
        amountMinor: r.amountMinor,
        state: r.state,
        vendorName: r.vendorName,
        autoReleaseAt: r.autoReleaseAt ?? null,
        createdAt: r.createdAt,
        stripePaymentIntentId: r.stripePaymentIntentId ?? null,
        hasTransfer: Boolean(r.hasTransfer),
      }));
    },

    /**
     * Returns webhook events in `failed` state (any age) or stuck in `processing`
     * for longer than `olderThanMinutes`. Defaults to `provider = "stripe"`.
     */
    async findFailedWebhookEventsForReconciliation(
      olderThanMinutes = 60,
      provider: "stripe" | "clerk" | "inngest" | undefined = "stripe",
    ): Promise<WebhookEvent[]> {
      const cutoff = new Date(Date.now() - olderThanMinutes * 60 * 1000);
      const stateCondition = or(
        eq(webhookEvents.state, "failed"),
        and(
          eq(webhookEvents.state, "processing"),
          lt(webhookEvents.createdAt, cutoff),
        ),
      );
      const whereClause = provider
        ? and(eq(webhookEvents.provider, provider), stateCondition)
        : stateCondition;

      const rows = await executor
        .select()
        .from(webhookEvents)
        .where(whereClause)
        .orderBy(desc(webhookEvents.createdAt))
        .limit(500);
      return rows.map(mapWebhookEvent);
    },

    /**
     * Returns recent `transfers` rows for Stripe Transfer reconciliation.
     */
    async findRecentTransfersForReconciliation(
      sinceHours = 24,
    ): Promise<ReconciliationTransferRow[]> {
      const since = new Date(Date.now() - sinceHours * 60 * 60 * 1000);
      const rows = await executor
        .select({
          id: transfers.id,
          paymentId: transfers.paymentId,
          stripeTransferId: transfers.stripeTransferId,
          amountMinor: transfers.amountMinor,
          createdAt: transfers.createdAt,
        })
        .from(transfers)
        .where(gte(transfers.createdAt, since))
        .orderBy(desc(transfers.createdAt))
        .limit(50);

      return rows.map((r) => ({
        id: r.id,
        paymentId: r.paymentId,
        stripeTransferId: r.stripeTransferId,
        amountMinor: r.amountMinor,
        createdAt: r.createdAt,
      }));
    },

    /**
     * Returns unresolved disputes (`open` or `under_review`) whose `opened_at`
     * exceeds the SLA threshold (default 48 hours).
     */
    async findBreachedDisputesForReconciliation(
      slaHours = 48,
    ): Promise<DisputeSlaBreachRow[]> {
      const cutoff = new Date(Date.now() - slaHours * 60 * 60 * 1000);
      const rows = await executor
        .select({
          id: disputes.id,
          bookingId: disputes.bookingId,
          state: disputes.state,
          openedAt: disputes.openedAt,
        })
        .from(disputes)
        .where(
          and(
            inArray(disputes.state, ["open", "under_review"]),
            lt(disputes.openedAt, cutoff),
          ),
        )
        .orderBy(asc(disputes.openedAt))
        .limit(100);

      return rows.map((r) => ({
        id: r.id,
        bookingId: r.bookingId,
        state: r.state,
        openedAt: r.openedAt,
      }));
    },

    // ── Order management ─────────────────────────────────────────────────────

    async findOrdersForAdmin(filter: {
      status?: string;
      q?: string;
      cursor?: string;
      limit?: number;
    }): Promise<AdminOrderRow[]> {
      const lim = filter.limit ?? 50;
      const rows = await executor
        .select({
          id: orders.id,
          sellerName: sql<string>`COALESCE((SELECT business_name FROM vendor_profiles WHERE user_id = ${orders.sellerId}), (SELECT email FROM users WHERE id = ${orders.sellerId}))`,
          customerEmail: users.email,
          status: orders.status,
          placedAt: orders.createdAt,
          totalMinor: orders.totalMinor,
          itemCount: sql<number>`(SELECT COUNT(*) FROM order_items oi WHERE oi.order_id = ${orders.id})`,
          paymentState: sql<string | null>`(SELECT state FROM payments WHERE order_id = ${orders.id} LIMIT 1)`,
        })
        .from(orders)
        .innerJoin(users, eq(orders.customerId, users.id))
        .where(
          and(
            filter.status ? eq(orders.status, filter.status as "confirmed") : undefined,
            filter.q
              ? or(
                  ilike(users.email, `%${filter.q}%`),
                  ilike(orders.id, `%${filter.q}%`),
                )
              : undefined,
            filter.cursor ? lt(orders.id, filter.cursor) : undefined,
          ),
        )
        .orderBy(desc(orders.createdAt))
        .limit(lim);

      const canonical: AdminOrderRow[] = rows.map((r) => ({
        id: r.id,
        sellerName: r.sellerName,
        customerEmail: r.customerEmail,
        itemCount: Number(r.itemCount),
        totalMinor: r.totalMinor,
        status: r.status,
        paymentState: r.paymentState ?? null,
        placedAt: r.placedAt,
      }));

      const liveStatuses = filter.status
        ? liveInvoiceStatusesForOrderStatus(filter.status)
        : undefined;
      if (liveStatuses && liveStatuses.length === 0) {
        return canonical;
      }

      const liveRows = await executor
        .select({
          id: liveInvoices.id,
          refId: liveInvoices.refId,
          providerName: liveInvoices.providerName,
          customerEmail: users.email,
          status: liveInvoices.status,
          paidAt: liveInvoices.paidAt,
          createdAt: liveInvoices.createdAt,
          totalMinor: liveInvoices.totalMinor,
        })
        .from(liveInvoices)
        .innerJoin(users, eq(liveInvoices.customerUserId, users.id))
        .where(
          and(
            eq(liveInvoices.kind, "product"),
            liveStatuses ? inArray(liveInvoices.status, liveStatuses) : undefined,
            filter.q
              ? or(
                  ilike(users.email, `%${filter.q}%`),
                  ilike(liveInvoices.refId, `%${filter.q}%`),
                  ilike(liveInvoices.id, `%${filter.q}%`),
                  ilike(liveInvoices.providerName, `%${filter.q}%`),
                  ilike(liveInvoices.title, `%${filter.q}%`),
                )
              : undefined,
          ),
        )
        .orderBy(desc(liveInvoices.createdAt))
        .limit(lim);

      const bridged: AdminOrderRow[] = liveRows.map((r) => ({
        id: r.refId,
        sellerName: r.providerName,
        customerEmail: r.customerEmail,
        itemCount: 1,
        totalMinor: r.totalMinor,
        status: mapLiveInvoiceToOrderStatus(r.status),
        paymentState: mapLiveInvoiceToPaymentState(r.status),
        placedAt: r.paidAt ?? r.createdAt,
      }));

      return [...canonical, ...bridged]
        .sort((a, b) => b.placedAt.getTime() - a.placedAt.getTime())
        .slice(0, lim);
    },

    // ── User management ──────────────────────────────────────────────────────

    async findUsersForAdmin(filter: {
      q?: string;
      cursor?: string;
      limit?: number;
    }): Promise<AdminUserRow[]> {
      const lim = filter.limit ?? 50;
      const rows = await executor
        .select({
          id: users.id,
          email: users.email,
          status: users.status,
          isAdmin: users.isAdmin,
          adminRoles: users.adminRoles,
          joinedAt: users.createdAt,
          hasVendor: sql<boolean>`EXISTS(SELECT 1 FROM vendor_profiles WHERE user_id = ${users.id})`,
          hasSeller: sql<boolean>`EXISTS(SELECT 1 FROM vendor_profiles WHERE user_id = ${users.id} AND is_seller = true)`,
          hasCustomer: sql<boolean>`EXISTS(SELECT 1 FROM customer_profiles WHERE user_id = ${users.id})`,
        })
        .from(users)
        .where(
          and(
            filter.q
              ? or(ilike(users.email, `%${filter.q}%`))
              : undefined,
            filter.cursor ? lt(users.id, filter.cursor) : undefined,
          ),
        )
        .orderBy(desc(users.createdAt))
        .limit(lim);

      return rows.map((r) => {
        const roles: string[] = [];
        if (r.hasCustomer) roles.push("customer");
        if (r.hasVendor) roles.push("vendor");
        if (r.hasSeller) roles.push("seller");
        if (r.isAdmin) roles.push("admin");
        return {
          id: r.id,
          email: r.email,
          status: r.status,
          roles,
          isAdmin: r.isAdmin,
          adminRoles: parseAdminRoleArray(r.adminRoles),
          joinedAt: r.joinedAt,
        };
      });
    },

    async findUserDetailForAdmin(userId: string): Promise<AdminUserDetail | null> {
      const [row] = await executor
        .select({
          id: users.id,
          email: users.email,
          status: users.status,
          isAdmin: users.isAdmin,
          adminRoles: users.adminRoles,
          clerkUserId: users.clerkUserId,
          joinedAt: users.createdAt,
          vendorId: vendorProfiles.id,
          businessName: vendorProfiles.businessName,
        })
        .from(users)
        .leftJoin(vendorProfiles, eq(vendorProfiles.userId, users.id))
        .where(eq(users.id, userId))
        .limit(1);

      if (!row) return null;
      const roles: string[] = [];
      if (row.vendorId) roles.push("vendor");
      return {
        id: row.id,
        email: row.email,
        status: row.status,
        roles,
        isAdmin: row.isAdmin,
        adminRoles: parseAdminRoleArray(row.adminRoles),
        joinedAt: row.joinedAt,
        vendorId: row.vendorId ?? null,
        businessName: row.businessName ?? null,
        clerkUserId: row.clerkUserId,
      };
    },

    async suspendUser(userId: string, adminId: string, reason: string): Promise<void> {
      await executor.transaction(async (tx) => {
        await tx
          .update(users)
          .set({ status: "suspended", updatedAt: new Date() })
          .where(eq(users.id, userId));
        await tx.insert(auditLog).values({
          id: newUlid(),
          actorId: adminId,
          action: "user.suspend",
          resourceType: "user",
          resourceId: userId,
          metadata: { reason },
          at: Date.now(),
        });
      });
    },

    async reinstateUser(userId: string, adminId: string): Promise<void> {
      await executor.transaction(async (tx) => {
        await tx
          .update(users)
          .set({ status: "active", updatedAt: new Date() })
          .where(eq(users.id, userId));
        await tx.insert(auditLog).values({
          id: newUlid(),
          actorId: adminId,
          action: "user.reinstate",
          resourceType: "user",
          resourceId: userId,
          metadata: null,
          at: Date.now(),
        });
      });
    },

    async findAdminUsers(): Promise<AdminUserRow[]> {
      const rows = await executor
        .select({
          id: users.id,
          email: users.email,
          status: users.status,
          isAdmin: users.isAdmin,
          adminRoles: users.adminRoles,
          joinedAt: users.createdAt,
        })
        .from(users)
        .where(eq(users.isAdmin, true))
        .orderBy(asc(users.createdAt));

      const adminIds = rows.map((r) => r.id);
      const promotedByMap = new Map<string, string>();

      if (adminIds.length > 0) {
        try {
          const auditRows = await executor
            .select({
              resourceId: auditLog.resourceId,
              actorEmail: users.email,
            })
            .from(auditLog)
            .innerJoin(users, eq(users.id, auditLog.actorId))
            .where(
              and(
                eq(auditLog.resourceType, "user"),
                inArray(auditLog.resourceId, adminIds),
                inArray(auditLog.action, ["admin.promote", "admin.bootstrap", "admin.invite_accepted"]),
              ),
            )
            .orderBy(desc(auditLog.at));

          for (const entry of auditRows) {
            if (!promotedByMap.has(entry.resourceId)) {
              promotedByMap.set(entry.resourceId, entry.actorEmail);
            }
          }
        } catch {
          // Non-fatal: fall back to null promotedBy if audit_log lookup fails
        }
      }

      return rows.map((r) => ({
        id: r.id,
        email: r.email,
        status: r.status,
        roles: ["admin"],
        isAdmin: r.isAdmin,
        adminRoles: parseAdminRoleArray(r.adminRoles),
        promotedBy: promotedByMap.get(r.id) ?? null,
        joinedAt: r.joinedAt,
      }));
    },

    async countActiveSuperAdmins(): Promise<number> {
      const result: unknown = await executor.execute(sql`
        SELECT COUNT(*)::int AS cnt
        FROM users
        WHERE is_admin = true
          AND status = 'active'
          AND 'super_admin' = ANY(admin_roles)
      `);
      const rows = Array.isArray(result) ? result : (result as { rows: unknown[] }).rows ?? [];
      const first = (rows[0] ?? {}) as Record<string, unknown>;
      return Number(first["cnt"] ?? 0);
    },

    async promoteToAdmin(
      userId: string,
      actorId: string,
      adminRoles: AdminRole[] = ["support"],
    ): Promise<void> {
      await executor.transaction(async (tx) => {
        await tx
          .update(users)
          .set({ isAdmin: true, adminRoles, updatedAt: new Date() })
          .where(eq(users.id, userId));
        await tx.insert(auditLog).values({
          id: newUlid(),
          actorId,
          action: "admin.promote",
          resourceType: "user",
          resourceId: userId,
          metadata: { adminRoles },
          at: Date.now(),
        });
      });
    },

    async updateAdminRoles(
      userId: string,
      adminRoles: AdminRole[],
      actorId: string,
    ): Promise<void> {
      await executor.transaction(async (tx) => {
        await tx
          .update(users)
          .set({
            isAdmin: adminRoles.length > 0,
            adminRoles,
            updatedAt: new Date(),
          })
          .where(eq(users.id, userId));
        await tx.insert(auditLog).values({
          id: newUlid(),
          actorId,
          action: "admin.roles_update",
          resourceType: "user",
          resourceId: userId,
          metadata: { adminRoles },
          at: Date.now(),
        });
      });
    },

    async revokeAdmin(userId: string, actorId: string): Promise<void> {
      await executor.transaction(async (tx) => {
        await tx
          .update(users)
          .set({ isAdmin: false, adminRoles: [], updatedAt: new Date() })
          .where(eq(users.id, userId));
        await tx.insert(auditLog).values({
          id: newUlid(),
          actorId,
          action: "admin.revoke",
          resourceType: "user",
          resourceId: userId,
          metadata: null,
          at: Date.now(),
        });
      });
    },

    async softDeleteUser(
      userId: string,
      actorId: string,
    ): Promise<{ ok: true } | { ok: false; code: "BLOCKED" | "NOT_FOUND"; message: string }> {
      const target = await this.findUserDetailForAdmin(userId);
      if (!target) {
        return { ok: false, code: "NOT_FOUND", message: "User not found" };
      }

      const blockerResult: unknown = await executor.execute(sql`
        SELECT
          (SELECT COUNT(*)::int FROM bookings b
           LEFT JOIN vendor_profiles vp ON vp.id = b.vendor_id
           WHERE (b.customer_id = ${userId} OR vp.user_id = ${userId})
             AND b.status IN ('requested', 'accepted', 'confirmed', 'in_progress', 'disputed')) AS active_bookings,
          (SELECT COUNT(*)::int FROM orders o
           WHERE (o.customer_id = ${userId} OR o.seller_id = ${userId})
             AND o.status IN ('pending', 'confirmed', 'processing', 'shipped', 'disputed')) AS active_orders
      `);
      const blockerRows = Array.isArray(blockerResult)
        ? blockerResult
        : (blockerResult as { rows: unknown[] }).rows ?? [];
      const bRow = (blockerRows[0] ?? {}) as Record<string, unknown>;
      if (Number(bRow["active_bookings"] ?? 0) > 0 || Number(bRow["active_orders"] ?? 0) > 0) {
        return {
          ok: false,
          code: "BLOCKED",
          message: "Cannot delete user with active bookings or orders.",
        };
      }

      await executor.transaction(async (tx) => {
        const anonEmail = `deleted-${userId}@anonymised.servyn.local`;
        const anonClerkId = `deleted_${userId}`;
        await tx
          .update(users)
          .set({
            status: "deleted",
            email: anonEmail,
            phone: null,
            clerkUserId: anonClerkId,
            isAdmin: false,
            adminRoles: [],
            updatedAt: new Date(),
          })
          .where(eq(users.id, userId));
        await tx
          .update(customerProfiles)
          .set({ displayName: "Deleted User" })
          .where(eq(customerProfiles.userId, userId));
        await tx
          .update(vendorProfiles)
          .set({ businessName: "Deleted Business" })
          .where(eq(vendorProfiles.userId, userId));
        await tx.insert(auditLog).values({
          id: newUlid(),
          actorId,
          action: "user.delete",
          resourceType: "user",
          resourceId: userId,
          metadata: { anonymised: true },
          at: Date.now(),
        });
      });

      return { ok: true };
    },

    async createAdminInvitation(input: {
      id: string;
      token: string;
      email: string;
      adminRoles: AdminRole[];
      invitedBy: string;
      expiresAt: Date;
    }): Promise<void> {
      await executor.transaction(async (tx) => {
        await tx.insert(adminInvitations).values({
          id: input.id,
          token: input.token,
          email: input.email.trim().toLowerCase(),
          adminRoles: input.adminRoles,
          invitedBy: input.invitedBy,
          status: "pending",
          expiresAt: input.expiresAt,
          createdAt: new Date(),
        });
        await tx.insert(auditLog).values({
          id: newUlid(),
          actorId: input.invitedBy,
          action: "admin.invite_create",
          resourceType: "admin_invitation",
          resourceId: input.id,
          metadata: { email: input.email.trim().toLowerCase(), adminRoles: input.adminRoles },
          at: Date.now(),
        });
      });
    },

    async listAdminInvitations(limit = 50): Promise<AdminInvitationItem[]> {
      const rows = await executor
        .select({
          id: adminInvitations.id,
          token: adminInvitations.token,
          email: adminInvitations.email,
          adminRoles: adminInvitations.adminRoles,
          invitedByEmail: users.email,
          status: adminInvitations.status,
          acceptedAt: adminInvitations.acceptedAt,
          expiresAt: adminInvitations.expiresAt,
          createdAt: adminInvitations.createdAt,
        })
        .from(adminInvitations)
        .leftJoin(users, eq(adminInvitations.invitedBy, users.id))
        .orderBy(desc(adminInvitations.createdAt))
        .limit(limit);

      return rows.map((r) => ({
        id: r.id,
        token: r.token,
        email: r.email,
        adminRoles: parseAdminRoleArray(r.adminRoles),
        invitedByEmail: r.invitedByEmail ?? null,
        status: r.status,
        acceptedAt: r.acceptedAt ?? null,
        expiresAt: r.expiresAt,
        createdAt: r.createdAt,
      }));
    },

    async revokeAdminInvitation(invitationId: string, actorId: string): Promise<boolean> {
      return executor.transaction(async (tx) => {
        const updated = await tx
          .update(adminInvitations)
          .set({ status: "revoked" })
          .where(and(eq(adminInvitations.id, invitationId), eq(adminInvitations.status, "pending")))
          .returning({ id: adminInvitations.id });
        if (updated.length === 0) return false;
        await tx.insert(auditLog).values({
          id: newUlid(),
          actorId,
          action: "admin.invite_revoke",
          resourceType: "admin_invitation",
          resourceId: invitationId,
          metadata: null,
          at: Date.now(),
        });
        return true;
      });
    },

    // ── KPI counts ───────────────────────────────────────────────────────────

    async getAdminKpiCounts(): Promise<{
      openDisputes: number;
      oldestOpenDisputeHours: number | null;
      pendingVerifications: number;
      openSafeguarding: number;
      pendingReviews: number;
      openSupportTickets: number;
      paymentsHeldMinor: number;
      paymentsReleasedTodayMinor: number;
      openUserReports: number;
    }> {
      const result = await executor.execute(sql`
        SELECT
          (
            (SELECT COUNT(*) FROM disputes WHERE state IN ('open', 'under_review')) +
            (SELECT COUNT(*) FROM live_invoices WHERE status = 'disputed')
          )::int AS open_disputes,
          (
            SELECT EXTRACT(EPOCH FROM (NOW() - MIN(opened))) / 3600
            FROM (
              SELECT created_at AS opened FROM disputes WHERE state IN ('open', 'under_review')
              UNION ALL
              SELECT COALESCE(disputed_at, created_at) AS opened FROM live_invoices WHERE status = 'disputed'
            ) open_d
          ) AS oldest_open_dispute_hours,
          (SELECT COUNT(*) FROM verifications WHERE state = 'pending')::int AS pending_verifications,
          (SELECT COUNT(*) FROM safeguarding_reports WHERE state IN ('open', 'under_review'))::int AS open_safeguarding,
          (SELECT COUNT(*) FROM reviews WHERE moderation_state = 'pending')::int AS pending_reviews,
          (SELECT COUNT(*) FROM support_tickets WHERE state IN ('open', 'in_progress'))::int AS open_support_tickets,
          (SELECT COUNT(*) FROM support_tickets WHERE queue = 'listing_reports' AND state IN ('open', 'in_progress'))::int AS open_user_reports,
          (
            COALESCE((SELECT SUM(amount_minor) FROM payments WHERE state = 'held'), 0) +
            COALESCE((SELECT SUM(total_minor) FROM live_invoices WHERE status = 'paid_held'), 0)
          )::bigint AS payments_held_minor,
          (
            COALESCE((SELECT SUM(amount_minor) FROM payments WHERE state = 'released' AND released_at >= date_trunc('day', NOW())), 0) +
            COALESCE((SELECT SUM(total_minor) FROM live_invoices WHERE status = 'released' AND released_at >= date_trunc('day', NOW())), 0)
          )::bigint AS payments_released_today_minor
      `);

      // Neon/pg driver returns { rows: [...] } or the rows array directly — handle both
      const rows = Array.isArray(result) ? result : (result as { rows: unknown[] }).rows ?? [];
      const r = (rows[0] ?? {}) as Record<string, unknown>;
      const oldestHoursRaw = r["oldest_open_dispute_hours"];
      return {
        openDisputes: Number(r["open_disputes"] ?? 0),
        oldestOpenDisputeHours:
          oldestHoursRaw !== null && oldestHoursRaw !== undefined
            ? Math.max(0, Math.floor(Number(oldestHoursRaw)))
            : null,
        pendingVerifications: Number(r["pending_verifications"] ?? 0),
        openSafeguarding: Number(r["open_safeguarding"] ?? 0),
        pendingReviews: Number(r["pending_reviews"] ?? 0),
        openSupportTickets: Number(r["open_support_tickets"] ?? 0),
        paymentsHeldMinor: Number(r["payments_held_minor"] ?? 0),
        paymentsReleasedTodayMinor: Number(r["payments_released_today_minor"] ?? 0),
        openUserReports: Number(r["open_user_reports"] ?? 0),
      };
    },

    // ── U32: User reports KPI count ──────────────────────────────────────────

    async getOpenUserReportsCount(): Promise<number> {
      const result = await executor.execute(sql`
        SELECT COUNT(*)::int AS open_user_reports
        FROM support_tickets
        WHERE queue = 'listing_reports'
          AND state IN ('open', 'in_progress')
      `);
      const rows = Array.isArray(result) ? result : (result as { rows: unknown[] }).rows ?? [];
      const r = (rows[0] ?? {}) as Record<string, unknown>;
      return Number(r["open_user_reports"] ?? 0);
    },

    // ── U34: Vendor recruitment pipeline ─────────────────────────────────────

    async getRecruitmentVendorStats(): Promise<RecruitmentVendorStats> {
      const [statsRow] = await executor
        .select({
          total: sql<number>`COUNT(DISTINCT ${vendorProfiles.id})`,
          verified: sql<number>`COUNT(DISTINCT CASE WHEN ${vendorProfiles.verificationStatus} = 'verified' THEN ${vendorProfiles.id} END)`,
          active: sql<number>`COUNT(DISTINCT CASE WHEN EXISTS (
            SELECT 1 FROM services s WHERE s.vendor_id = ${vendorProfiles.id} AND s.listing_status = 'active'
          ) THEN ${vendorProfiles.id} END)`,
        })
        .from(vendorProfiles)
        .innerJoin(users, eq(vendorProfiles.userId, users.id))
        .where(sql`${users.status} != 'deleted'`);

      return {
        total: Number(statsRow?.total ?? 0),
        verified: Number(statsRow?.verified ?? 0),
        active: Number(statsRow?.active ?? 0),
      };
    },

    async getRecruitmentCategoryMix(): Promise<RecruitmentCategoryMixRow[]> {
      const result: unknown = await executor.execute(sql`
        SELECT
          c.id,
          c.name,
          c.slug,
          COUNT(DISTINCT CASE WHEN u.id IS NOT NULL THEN vp.id END)::int AS total,
          COUNT(DISTINCT CASE WHEN u.id IS NOT NULL AND EXISTS (
            SELECT 1 FROM services s WHERE s.vendor_id = vp.id AND s.listing_status = 'active'
          ) THEN vp.id END)::int AS active
        FROM categories c
        LEFT JOIN vendor_profiles vp ON vp.category_id = c.id
        LEFT JOIN users u ON u.id = vp.user_id AND u.status != 'deleted'
        WHERE c.kind = 'service' AND c.parent_id IS NULL AND c.active = true
        GROUP BY c.id, c.name, c.slug
        ORDER BY COUNT(DISTINCT CASE WHEN u.id IS NOT NULL THEN vp.id END) DESC, c.name ASC
      `);

      const rawRows: unknown = Array.isArray(result)
        ? result
        : typeof result === "object" && result !== null && "rows" in result
          ? result.rows
          : [];

      const RowArraySchema = z.array(
        z.object({
          id: z.string(),
          name: z.string(),
          slug: z.string(),
          total: z.coerce.number().int(),
          active: z.coerce.number().int(),
        }),
      );

      return RowArraySchema.parse(rawRows);
    },

    async listVendorInvitations(limit = 100): Promise<{
      items: RecruitmentInvitationRow[];
      total: number;
    }> {
      const [invRows, countRows] = await Promise.all([
        executor
          .select({
            id: vendorInvitations.id,
            note: vendorInvitations.note,
            status: vendorInvitations.status,
            token: vendorInvitations.token,
            expiresAt: vendorInvitations.expiresAt,
            claimedVendorId: vendorInvitations.claimedVendorId,
            claimedVendorName: vendorProfiles.businessName,
          })
          .from(vendorInvitations)
          .leftJoin(vendorProfiles, eq(vendorInvitations.claimedVendorId, vendorProfiles.id))
          .orderBy(desc(vendorInvitations.createdAt))
          .limit(limit),
        executor
          .select({ count: sql<number>`COUNT(*)::int` })
          .from(vendorInvitations),
      ]);

      return {
        items: invRows.map((r) => ({
          id: r.id,
          note: r.note ?? null,
          status: InvitationStatusSchema.parse(r.status),
          token: r.token,
          expiresAt: r.expiresAt,
          claimedVendorId: r.claimedVendorId ?? null,
          claimedVendorName: r.claimedVendorName ?? null,
        })),
        total: Number(countRows[0]?.count ?? 0),
      };
    },

    // ── U36: Admin dashboard charts data ─────────────────────────────────────

    async getAdminDashboardChartsData(days = 30): Promise<AdminDashboardChartsData> {
      const safeDays = Math.max(7, Math.min(90, Math.floor(days)));

      const slaRows = await executor
        .select()
        .from(auditLog)
        .where(and(eq(auditLog.resourceType, "sla_config"), eq(auditLog.resourceId, "current")))
        .orderBy(desc(auditLog.at))
        .limit(1)
        .catch(() => [] as AuditLogRow[]);

      const rawMeta = slaRows[0]?.metadata;
      const rawConfig =
        typeof rawMeta === "object" && rawMeta !== null && "config" in rawMeta
          ? rawMeta.config
          : undefined;
      const parsedSla = rawConfig !== undefined ? SlaConfigSchema.catch([]).parse(rawConfig) : [];
      const slaMap = new Map<SlaQueue, number>();
      for (const entry of parsedSla) {
        const clamped = Math.max(1, Math.min(720, Math.floor(entry.targetHours)));
        slaMap.set(entry.queue, clamped);
      }

      const disputesHours = slaMap.get("disputes") ?? 48;
      const verifHours = slaMap.get("verifications") ?? 72;
      const safetyHours = slaMap.get("safeguarding") ?? 12;
      const supportGeneralHours = slaMap.get("support_general") ?? 24;
      const supportPaymentsHours = slaMap.get("support_payments") ?? 24;
      const supportSafetyHours = slaMap.get("support_safety") ?? 24;
      const supportTechnicalHours = slaMap.get("support_technical") ?? 24;
      const reviewsHours = 48;

      const [trendRes, queueRes, paymentRes, funnelRes] = await Promise.all([
        executor.execute(sql`
          WITH days AS (
            SELECT generate_series(
              (CURRENT_DATE - (${safeDays}::int - 1) * INTERVAL '1 day')::date,
              CURRENT_DATE::date,
              INTERVAL '1 day'
            )::date AS d
          ),
          b AS (
            SELECT DATE_TRUNC('day', created_at)::date AS d,
                   COUNT(*)::int AS cnt,
                   COALESCE(SUM(gross_price_minor), 0)::bigint AS gmv
            FROM bookings
            WHERE created_at >= CURRENT_DATE - (${safeDays}::int * INTERVAL '1 day')
              AND status NOT IN ('cancelled', 'declined')
            GROUP BY 1
          ),
          o AS (
            SELECT DATE_TRUNC('day', created_at)::date AS d,
                   COUNT(*)::int AS cnt,
                   COALESCE(SUM(total_minor), 0)::bigint AS gmv
            FROM orders
            WHERE created_at >= CURRENT_DATE - (${safeDays}::int * INTERVAL '1 day')
              AND status NOT IN ('cancelled', 'pending')
            GROUP BY 1
          )
          SELECT
            TO_CHAR(days.d, 'YYYY-MM-DD') AS date,
            COALESCE(b.cnt, 0)::int AS bookings,
            COALESCE(o.cnt, 0)::int AS orders,
            (COALESCE(b.gmv, 0) + COALESCE(o.gmv, 0))::bigint AS gmv_minor
          FROM days
          LEFT JOIN b ON b.d = days.d
          LEFT JOIN o ON o.d = days.d
          ORDER BY days.d ASC
        `),
        executor.execute(sql`
          SELECT
            (
              (SELECT COUNT(*)::int FROM disputes WHERE state IN ('open', 'under_review')) +
              (SELECT COUNT(*)::int FROM live_invoices WHERE status = 'disputed')
            ) AS disputes_open,
            (
              (SELECT COUNT(*)::int FROM disputes WHERE state IN ('open', 'under_review') AND opened_at < NOW() - (${disputesHours}::int * INTERVAL '1 hour')) +
              (SELECT COUNT(*)::int FROM live_invoices WHERE status = 'disputed' AND COALESCE(disputed_at, created_at) < NOW() - (${disputesHours}::int * INTERVAL '1 hour'))
            ) AS disputes_breach,
            (SELECT COUNT(*)::int FROM support_tickets WHERE state IN ('open', 'in_progress')) AS support_open,
            (SELECT COUNT(*)::int FROM support_tickets WHERE state IN ('open', 'in_progress') AND created_at < NOW() - ((CASE queue WHEN 'payments' THEN ${supportPaymentsHours}::int WHEN 'safety' THEN ${supportSafetyHours}::int WHEN 'technical' THEN ${supportTechnicalHours}::int ELSE ${supportGeneralHours}::int END) * INTERVAL '1 hour')) AS support_breach,
            (SELECT COUNT(*)::int FROM verifications WHERE state = 'pending') AS verif_open,
            (SELECT COUNT(*)::int FROM verifications WHERE state = 'pending' AND created_at < NOW() - (${verifHours}::int * INTERVAL '1 hour')) AS verif_breach,
            (SELECT COUNT(*)::int FROM safeguarding_reports WHERE state IN ('open', 'under_review')) AS safety_open,
            (SELECT COUNT(*)::int FROM safeguarding_reports WHERE state IN ('open', 'under_review') AND created_at < NOW() - (${safetyHours}::int * INTERVAL '1 hour')) AS safety_breach,
            (SELECT COUNT(*)::int FROM reviews WHERE moderation_state = 'pending') AS reviews_open,
            (SELECT COUNT(*)::int FROM reviews WHERE moderation_state = 'pending' AND created_at < NOW() - (${reviewsHours}::int * INTERVAL '1 hour')) AS reviews_breach
        `),
        executor.execute(sql`
          WITH combined AS (
            SELECT created_at, state, amount_minor
            FROM payments
            WHERE created_at >= CURRENT_DATE - (${safeDays}::int * INTERVAL '1 day')
            UNION ALL
            SELECT
              created_at,
              CASE status
                WHEN 'paid_held' THEN 'held'
                WHEN 'delivered' THEN 'releasable'
                WHEN 'released' THEN 'released'
                WHEN 'refunded' THEN 'refunded'
                ELSE 'other'
              END AS state,
              total_minor AS amount_minor
            FROM live_invoices
            WHERE created_at >= CURRENT_DATE - (${safeDays}::int * INTERVAL '1 day')
              AND status IN ('paid_held', 'delivered', 'released', 'refunded')
          )
          SELECT
            TO_CHAR(DATE_TRUNC('week', created_at)::date, 'DD Mon') AS label,
            DATE_TRUNC('week', created_at)::date AS week_start,
            COALESCE(SUM(CASE WHEN state IN ('held', 'releasable') THEN amount_minor ELSE 0 END), 0)::bigint AS held_minor,
            COALESCE(SUM(CASE WHEN state = 'released' THEN amount_minor ELSE 0 END), 0)::bigint AS released_minor,
            COALESCE(SUM(CASE WHEN state IN ('refund_pending', 'refunded') THEN amount_minor ELSE 0 END), 0)::bigint AS refunded_minor
          FROM combined
          GROUP BY 1, 2
          ORDER BY 2 ASC
        `),
        executor.execute(sql`
          SELECT
            (SELECT COUNT(*)::int FROM vendor_invitations) AS invited,
            (SELECT COUNT(DISTINCT vp.id)::int FROM vendor_profiles vp INNER JOIN users u ON u.id = vp.user_id WHERE u.status != 'deleted') AS applied,
            (SELECT COUNT(DISTINCT vp.id)::int FROM vendor_profiles vp INNER JOIN users u ON u.id = vp.user_id WHERE u.status != 'deleted' AND vp.verification_status = 'verified') AS verified,
            (SELECT COUNT(DISTINCT vp.id)::int FROM vendor_profiles vp INNER JOIN users u ON u.id = vp.user_id WHERE u.status != 'deleted' AND (EXISTS (SELECT 1 FROM services s WHERE s.vendor_id = vp.id AND s.listing_status = 'active') OR EXISTS (SELECT 1 FROM products p WHERE p.seller_id = vp.user_id AND p.listing_status = 'active'))) AS active
        `),
      ]);

      const extractRows = (res: unknown): Record<string, unknown>[] => {
        if (Array.isArray(res)) return res as Record<string, unknown>[];
        if (typeof res === "object" && res !== null && "rows" in res && Array.isArray(res.rows)) {
          return res.rows as Record<string, unknown>[];
        }
        return [];
      };

      const dailyTrend: AdminDailyTrendPoint[] = extractRows(trendRes).map((r) => ({
        date: typeof r["date"] === "string" ? r["date"] : "",
        bookings: Number(r["bookings"] ?? 0),
        orders: Number(r["orders"] ?? 0),
        gmvMinor: Number(r["gmv_minor"] ?? 0),
      }));

      const q = extractRows(queueRes)[0] ?? {};
      const queueBacklog: AdminQueueBacklogPoint[] = [
        {
          queue: "Disputes",
          open: Number(q["disputes_open"] ?? 0),
          slaBreached: Number(q["disputes_breach"] ?? 0),
          href: "/admin/disputes",
        },
        {
          queue: "Support",
          open: Number(q["support_open"] ?? 0),
          slaBreached: Number(q["support_breach"] ?? 0),
          href: "/admin/support",
        },
        {
          queue: "Verification",
          open: Number(q["verif_open"] ?? 0),
          slaBreached: Number(q["verif_breach"] ?? 0),
          href: "/admin/verification",
        },
        {
          queue: "Safety",
          open: Number(q["safety_open"] ?? 0),
          slaBreached: Number(q["safety_breach"] ?? 0),
          href: "/admin/safety",
        },
        {
          queue: "Reviews",
          open: Number(q["reviews_open"] ?? 0),
          slaBreached: Number(q["reviews_breach"] ?? 0),
          href: "/admin/reviews",
        },
      ];

      const paymentFlow: AdminPaymentFlowPoint[] = extractRows(paymentRes).map((r) => ({
        label: typeof r["label"] === "string" ? r["label"] : "",
        heldMinor: Number(r["held_minor"] ?? 0),
        releasedMinor: Number(r["released_minor"] ?? 0),
        refundedMinor: Number(r["refunded_minor"] ?? 0),
      }));

      const f = extractRows(funnelRes)[0] ?? {};
      const onboardingFunnel: AdminOnboardingFunnelPoint[] = [
        { stage: "Invited", count: Number(f["invited"] ?? 0) },
        { stage: "Applied", count: Number(f["applied"] ?? 0) },
        { stage: "Verified", count: Number(f["verified"] ?? 0) },
        { stage: "Active", count: Number(f["active"] ?? 0) },
      ];

      return {
        dailyTrend,
        queueBacklog,
        paymentFlow,
        onboardingFunnel,
      };
    },

    async findModerationTriageItem(
      kind: "review" | "service" | "product",
      id: string,
    ): Promise<{
      kind: "review" | "service" | "product";
      title?: string;
      body: string | null;
      rating?: number;
      listingStatus?: string;
    } | null> {
      if (kind === "review") {
        const [row] = await executor
          .select({ body: reviews.body, rating: reviews.rating })
          .from(reviews)
          .where(eq(reviews.id, id))
          .limit(1);
        return row ? { kind: "review", body: row.body, rating: row.rating } : null;
      }

      if (kind === "service") {
        const [row] = await executor
          .select({
            title: services.title,
            description: services.description,
            listingStatus: services.listingStatus,
          })
          .from(services)
          .where(eq(services.id, id))
          .limit(1);
        return row
          ? {
              kind: "service",
              title: row.title,
              body: row.description,
              listingStatus: row.listingStatus,
            }
          : null;
      }

      const [row] = await executor
        .select({
          title: products.title,
          description: products.description,
          listingStatus: products.listingStatus,
        })
        .from(products)
        .where(eq(products.id, id))
        .limit(1);
      return row
        ? {
            kind: "product",
            title: row.title,
            body: row.description,
            listingStatus: row.listingStatus,
          }
        : null;
    },

    async findFlaggedListingsForAdmin(): Promise<{
      serviceListings: FlaggedListingRow[];
      productListings: FlaggedListingRow[];
    }> {
      const openListingReportTickets = await executor
        .select({ notes: supportTickets.notes })
        .from(supportTickets)
        .where(
          and(
            eq(supportTickets.queue, "listing_reports"),
            inArray(supportTickets.state, ["open", "in_progress"]),
          ),
        )
        .limit(200);

      const reportedIdSet = new Set<string>();
      for (const ticket of openListingReportTickets) {
        const parsedNotes = TicketNotesArraySchema.catch([]).parse(ticket.notes ?? []);
        for (const entry of parsedNotes) {
          if (
            entry.subjectKind === "listing" &&
            typeof entry.subjectId === "string" &&
            entry.subjectId.length > 0
          ) {
            reportedIdSet.add(entry.subjectId);
          }
        }
      }
      const reportedIds = [...reportedIdSet];

      const [flaggedServices, flaggedProducts] = await Promise.all([
        executor
          .select({
            id: services.id,
            title: services.title,
            listingStatus: services.listingStatus,
            createdAt: services.createdAt,
            vendorId: services.vendorId,
            vendorName: vendorProfiles.businessName,
          })
          .from(services)
          .leftJoin(vendorProfiles, eq(services.vendorId, vendorProfiles.id))
          .where(
            reportedIds.length > 0
              ? or(
                  eq(services.listingStatus, "flagged"),
                  eq(services.listingStatus, "edit_requested"),
                  and(
                    inArray(services.id, reportedIds),
                    inArray(services.listingStatus, ["active", "paused", "draft"]),
                  ),
                )
              : or(eq(services.listingStatus, "flagged"), eq(services.listingStatus, "edit_requested")),
          )
          .limit(100),
        executor
          .select({
            id: products.id,
            title: products.title,
            listingStatus: products.listingStatus,
            createdAt: products.createdAt,
            sellerId: products.sellerId,
            vendorName: vendorProfiles.businessName,
          })
          .from(products)
          .leftJoin(vendorProfiles, eq(products.sellerId, vendorProfiles.userId))
          .where(
            reportedIds.length > 0
              ? or(
                  eq(products.listingStatus, "flagged"),
                  eq(products.listingStatus, "edit_requested"),
                  and(
                    inArray(products.id, reportedIds),
                    inArray(products.listingStatus, ["active", "paused", "draft"]),
                  ),
                )
              : or(eq(products.listingStatus, "flagged"), eq(products.listingStatus, "edit_requested")),
          )
          .limit(100),
      ]);

      return {
        serviceListings: flaggedServices.map((s) => ({
          id: s.id,
          kind: "service" as const,
          title: s.title,
          vendorName: s.vendorName ?? s.vendorId,
          listingStatus: s.listingStatus,
          createdAt: s.createdAt,
        })),
        productListings: flaggedProducts.map((p) => ({
          id: p.id,
          kind: "product" as const,
          title: p.title,
          vendorName: p.vendorName ?? p.sellerId,
          listingStatus: p.listingStatus,
          createdAt: p.createdAt,
        })),
      };
    },
  };
}

export type AdminRepository = ReturnType<typeof createAdminRepository>;
