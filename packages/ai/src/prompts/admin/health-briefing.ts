import "server-only";
import { z } from "zod";

export const AdminBriefingAreaSchema = z.enum([
  "disputes",
  "support",
  "verification",
  "safety",
  "reviews",
  "payments",
  "listings",
]);

export const AdminBriefingActionSchema = z.object({
  severity: z.enum(["high", "medium", "low"]),
  title: z.string().min(1).max(120),
  whyItMatters: z.string().min(1).max(240),
  suggestedAction: z.string().min(1).max(240),
  href: z.string().startsWith("/admin"),
  area: AdminBriefingAreaSchema,
});

export const AdminHealthBriefingSchema = z.object({
  status: z.enum(["healthy", "needs_attention", "critical"]),
  headline: z.string().min(1).max(140),
  summary: z.string().min(1).max(400),
  actions: z.array(AdminBriefingActionSchema).max(6),
});

export type AdminBriefingArea = z.infer<typeof AdminBriefingAreaSchema>;
export type AdminBriefingAction = z.infer<typeof AdminBriefingActionSchema>;
export type AdminHealthBriefing = z.infer<typeof AdminHealthBriefingSchema>;

export const ADMIN_HEALTH_BRIEFING_JSON_SCHEMA: Record<string, unknown> = {
  type: "object",
  properties: {
    status: { type: "string", enum: ["healthy", "needs_attention", "critical"] },
    headline: { type: "string" },
    summary: { type: "string" },
    actions: {
      type: "array",
      items: {
        type: "object",
        properties: {
          severity: { type: "string", enum: ["high", "medium", "low"] },
          title: { type: "string" },
          whyItMatters: { type: "string" },
          suggestedAction: { type: "string" },
          href: { type: "string" },
          area: {
            type: "string",
            enum: ["disputes", "support", "verification", "safety", "reviews", "payments", "listings"],
          },
        },
        required: ["severity", "title", "whyItMatters", "suggestedAction", "href", "area"],
      },
    },
  },
  required: ["status", "headline", "summary", "actions"],
};

export interface AdminBriefingInput {
  openDisputes?: number;
  oldestOpenDisputeHours?: number | null;
  pendingVerifications?: number;
  openSafeguarding?: number;
  pendingReviews?: number;
  openSupportTickets?: number;
  paymentsHeldMinor?: number;
  paymentsReleasedTodayMinor?: number;
  slaBreaches?: Array<{ queue: string; open: number; slaBreached: number; href: string }>;
  allowedAreas: AdminBriefingArea[];
}

export const ADMIN_HEALTH_BRIEFING_SYSTEM = `You are Servyn's Operations Co-Pilot for the UK-based Afro-Caribbean services & African products marketplace admin console.
Your job is to produce a crisp, actionable bird's-eye runtime briefing from aggregate queue metrics and SLA breaches.

Strict rules:
1. Only reference numbers, queues, and areas present in the provided metrics. Never invent counts or user details.
2. Only emit actions whose "area" is in the provided allowedAreas list, and use valid /admin/* paths (/admin/disputes, /admin/support, /admin/verification, /admin/safety, /admin/reviews, /admin/payments, /admin/listings).
3. Legal copy rule: NEVER use the words "escrow", "HMRC-approved", or "Servyn certifies suitability". Always say "protected payment".
4. Prioritize high-severity items (safeguarding, SLA-breaching disputes, overdue verifications) first.`;

export function adminHealthBriefingPrompt(input: AdminBriefingInput): string {
  return `Generate a runtime operations briefing from these live metrics:
${JSON.stringify(input, null, 2)}`;
}
