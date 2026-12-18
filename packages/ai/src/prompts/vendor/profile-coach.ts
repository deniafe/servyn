import "server-only";
import { z } from "zod";
import { sanitizeTextForLlm } from "../../sanitize";

const ALLOWED_COACH_ROUTES = new Set([
  "/vendor",
  "/vendor/profile",
  "/vendor/services",
  "/vendor/services/new",
  "/vendor/availability",
  "/vendor/connect",
  "/vendor/verification",
  "/vendor/earnings",
  "/vendor/bookings",
  "/vendor/requests",
  "/vendor/quotes",
  "/vendor/reviews",
  "/vendor/exports",
  "/seller",
  "/seller/storefront",
  "/seller/products",
  "/seller/products/new",
  "/seller/orders",
  "/seller/enquiries",
  "/seller/messages",
]);

export const VendorCoachRecommendationSchema = z.object({
  priority: z.enum(["high", "medium", "low"]),
  category: z.enum(["profile", "pricing", "listings", "trust"]),
  title: z.string().min(1).max(100),
  action: z.string().min(1).max(220),
  href: z
    .string()
    .transform((v) => (v === "/seller/connect" ? "/vendor/connect" : v))
    .refine(
      (v) => ALLOWED_COACH_ROUTES.has(v),
      "Must be a valid /vendor/* or /seller/* path",
    ),
});

export const VendorProfileCoachSchema = z.object({
  score: z.number().int().min(0).max(100),
  headline: z.string().min(1).max(120),
  summary: z.string().min(1).max(320),
  recommendations: z.array(VendorCoachRecommendationSchema).max(5),
});

export type VendorCoachRecommendation = z.infer<typeof VendorCoachRecommendationSchema>;
export type VendorProfileCoach = z.infer<typeof VendorProfileCoachSchema>;

export const VENDOR_PROFILE_COACH_JSON_SCHEMA: Record<string, unknown> = {
  type: "object",
  properties: {
    score: { type: "integer" },
    headline: { type: "string" },
    summary: { type: "string" },
    recommendations: {
      type: "array",
      items: {
        type: "object",
        properties: {
          priority: { type: "string", enum: ["high", "medium", "low"] },
          category: { type: "string", enum: ["profile", "pricing", "listings", "trust"] },
          title: { type: "string" },
          action: { type: "string" },
          href: { type: "string" },
        },
        required: ["priority", "category", "title", "action", "href"],
      },
    },
  },
  required: ["score", "headline", "summary", "recommendations"],
};

export interface VendorProfileCoachInput {
  role: "vendor" | "seller";
  businessName: string | null;
  hasDescription: boolean;
  hasProfileImage: boolean;
  verificationStatus: string;
  hasStripeConnect: boolean;
  activeListingsCount: number;
  draftListingsCount: number;
  minPriceMinor: number | null;
  maxPriceMinor: number | null;
  avgPriceMinor: number | null;
}

export const VENDOR_PROFILE_COACH_SYSTEM = `You are Servyn's Growth & Profile Coach for UK Afro-Caribbean service vendors and African-product sellers.
Score the provider's readiness (0–100) and give up to 5 actionable, encouraging recommendations covering profile completeness, pricing clarity, listings, and trust/payout readiness.

Strict rules:
1. Only reference metrics present in the input. Never invent competitor prices or booking counts.
2. Use valid in-app paths:
   - Vendor role: /vendor/profile, /vendor/services, /vendor/services/new, /vendor/verification, /vendor/connect, /vendor/availability
   - Seller role: /seller/storefront, /seller/products, /seller/products/new, /vendor/verification, /vendor/connect
3. Legal copy rule: NEVER use the words "escrow", "HMRC-approved", or "Servyn certifies suitability".`;

export function vendorProfileCoachPrompt(input: VendorProfileCoachInput): string {
  return JSON.stringify(
    {
      ...input,
      businessName: input.businessName ? sanitizeTextForLlm(input.businessName) : null,
    },
    null,
    2,
  );
}
