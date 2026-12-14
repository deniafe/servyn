import { z } from "zod/v4";

export const OrderStatusSchema = z.enum([
  "pending",
  "confirmed",
  "processing",
  "shipped",
  "delivered",
  "completed",
  "cancelled",
  "refunded",
]);
export type OrderStatus = z.infer<typeof OrderStatusSchema>;

export const StatusHistoryEntrySchema = z.object({
  status: z.string(),
  at: z.string(), // ISO timestamp
});
export type StatusHistoryEntry = z.infer<typeof StatusHistoryEntrySchema>;

export const DeliveryDetailsSchema = z.object({
  fullName: z.string(),
  addressLine1: z.string(),
  addressLine2: z.string().optional(),
  city: z.string(),
  postcode: z.string(),
  country: z.string().default("GB"),
  phone: z.string().optional(),
  instructions: z.string().optional(),
  deliveryMethod: z.enum(["standard", "express"]).optional(),
  deliveryMinor: z.number().int().nonnegative().optional(),
  statusHistory: z.array(StatusHistoryEntrySchema).optional(),
});
export type DeliveryDetails = z.infer<typeof DeliveryDetailsSchema>;

export const BulkEnquiryRequestSchema = z.object({
  quantity: z.number().int().positive(),
  notes: z.string().optional(),
  preferredDeliveryDate: z.string().optional(),
  contactNote: z.string().max(200).optional(),
  declineReason: z.string().max(300).optional(),
});
export type BulkEnquiryRequest = z.infer<typeof BulkEnquiryRequestSchema>;

export const BulkQuoteLineSchema = z.object({
  description: z.string(),
  unitPriceMinor: z.number().int().nonnegative(),
  quantity: z.number().int().positive(),
});
export const BulkQuoteLinesSchema = z.array(BulkQuoteLineSchema);
export type BulkQuoteLines = z.infer<typeof BulkQuoteLinesSchema>;
