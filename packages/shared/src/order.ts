import { z } from "zod";

// ── Cart item snapshot (persisted with line so it survives product edits) ────

export const CartItemSnapshotSchema = z.object({
  title: z.string(),
  image: z.string().nullable().optional(),
  sellerName: z.string().nullable().optional(),
  slug: z.string().nullable().optional(),
  categorySlug: z.string().nullable().optional(),
});
export type CartItemSnapshot = z.infer<typeof CartItemSnapshotSchema>;

// ── Server-side cart item DTO ────────────────────────────────────────────────

export const CartItemDtoSchema = z.object({
  id: z.string(),
  productId: z.string(),
  qty: z.number().int().positive(),
  unitPriceMinor: z.number().int().nonnegative(),
  isBulk: z.boolean(),
  snapshot: CartItemSnapshotSchema,
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type CartItemDto = z.infer<typeof CartItemDtoSchema>;

// ── Address ──────────────────────────────────────────────────────────────────

export const AddressSchema = z.object({
  fullName: z.string().min(2).max(100),
  line1: z.string().min(2).max(200),
  line2: z.string().max(200).optional(),
  city: z.string().min(2).max(100),
  postcode: z
    .string()
    .min(5)
    .max(10)
    .transform((v) => v.trim().toUpperCase()),
  country: z.string().length(2).default("GB"),
  phone: z.string().max(20).optional(),
});
export type Address = z.infer<typeof AddressSchema>;

export const SaveAddressInputSchema = AddressSchema.extend({
  saveForFuture: z.boolean().optional().default(false),
});
export type SaveAddressInput = z.infer<typeof SaveAddressInputSchema>;

export const AddressDtoSchema = AddressSchema.extend({
  id: z.string(),
  isDefault: z.boolean(),
  createdAt: z.string(),
});
export type AddressDto = z.infer<typeof AddressDtoSchema>;

// ── Delivery method ──────────────────────────────────────────────────────────

export const DeliveryMethodSchema = z.enum(["standard", "express"]);
export type DeliveryMethod = z.infer<typeof DeliveryMethodSchema>;

// ── Order item DTO ───────────────────────────────────────────────────────────

export const OrderItemDtoSchema = z.object({
  id: z.string(),
  productId: z.string(),
  qty: z.number().int().positive(),
  unitPriceMinor: z.number().int().nonnegative(),
  isBulk: z.boolean(),
  title: z.string(),
  image: z.string().nullable().optional(),
  createdAt: z.string(),
});
export type OrderItemDto = z.infer<typeof OrderItemDtoSchema>;

// ── Order payment state (mirrored from @servyn/domain-payments — shared must not import domain) ──
export const OrderPaymentStateSchema = z
  .enum([
    "requires_payment",
    "processing",
    "held",
    "releasable",
    "released",
    "refund_pending",
    "refunded",
    "error",
  ])
  .nullable()
  .optional();
export type OrderPaymentState = z.infer<typeof OrderPaymentStateSchema>;

// ── Order DTO ────────────────────────────────────────────────────────────────

export const OrderDtoSchema = z.object({
  id: z.string(),
  customerId: z.string(),
  sellerId: z.string(),
  status: z.enum([
    "pending",
    "confirmed",
    "processing",
    "shipped",
    "delivered",
    "completed",
    "cancelled",
    "refunded",
  ]),
  totalMinor: z.number().int().nonnegative(),
  deliveryMinor: z.number().int().nonnegative(),
  deliveryMethod: DeliveryMethodSchema,
  delivery: z.object({
    fullName: z.string(),
    addressLine1: z.string(),
    addressLine2: z.string().optional(),
    city: z.string(),
    postcode: z.string(),
    country: z.string(),
    phone: z.string().optional(),
  }),
  items: z.array(OrderItemDtoSchema),
  trackingCarrier: z.string().nullable().optional(),
  trackingNumber: z.string().nullable().optional(),
  returnRequestedAt: z.string().nullable().optional(),
  returnReason: z.string().nullable().optional(),
  statusHistory: z.array(z.object({ status: z.string(), at: z.string() })).optional().default([]),
  sellerName: z.string().optional(),
  customerDisplayName: z.string().optional(),
  // U28: payment FSM state for the order's Payment record (null for pre-U28 orders)
  paymentState: OrderPaymentStateSchema,
  paymentId: z.string().nullable().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type OrderDto = z.infer<typeof OrderDtoSchema>;

// ── Create order input ────────────────────────────────────────────────────────

/** Sent by CheckoutClient to POST /api/v1/orders */
export const CreateOrderInputSchema = z.object({
  addressId: z.string().min(1),
  deliveryMethod: DeliveryMethodSchema,
  /** Optional: existing pending order ID (e.g. converted from a bulk enquiry quote). */
  orderId: z.string().min(1).optional(),
  /** Optional: guest cart items transferred from session-storage. When absent,
   *  server loads from cart_items for this user. */
  guestItems: z
    .array(
      z.object({
        productId: z.string(),
        qty: z.number().int().positive(),
        isBulk: z.boolean(),
      }),
    )
    .optional(),
});
export type CreateOrderInput = z.infer<typeof CreateOrderInputSchema>;

export type CreateOrderResponse =
  | { ok: true; data: { clientSecret: string; orderId: string } }
  | { ok: false; error: { code: string; message: string; items?: StockConflictItem[] } };

export interface StockConflictItem {
  productId: string;
  title: string;
  requested: number;
  available: number;
}

// ── Bulk enquiry DTO ─────────────────────────────────────────────────────────

export const BulkQuoteLineSchema = z.object({
  description: z.string().min(1).max(200),
  unitPriceMinor: z.number().int().nonnegative(),
  quantity: z.number().int().positive(),
});
export type BulkQuoteLine = z.infer<typeof BulkQuoteLineSchema>;

export const SendQuoteInputSchema = z.object({
  lines: z.array(BulkQuoteLineSchema).min(1).max(20),
  notes: z.string().max(500).optional(),
});
export type SendQuoteInput = z.infer<typeof SendQuoteInputSchema>;

export const BulkEnquiryDtoSchema = z.object({
  id: z.string(),
  productId: z.string(),
  productTitle: z.string(),
  productSlug: z.string(),
  productImage: z.string().nullable().optional(),
  customerId: z.string(),
  customerDisplayName: z.string().optional(),
  sellerId: z.string(),
  state: z.enum(["enquired", "quoted", "converted", "declined"]),
  request: z.object({
    quantity: z.number().int().positive(),
    notes: z.string().optional(),
    contactNote: z.string().optional(),
    declineReason: z.string().optional(),
  }),
  quoteLines: z.array(BulkQuoteLineSchema).nullable(),
  quoteTotalMinor: z.number().int().nonnegative().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type BulkEnquiryDto = z.infer<typeof BulkEnquiryDtoSchema>;

// ── API response schemas & types ────────────────────────────────────────────

export const ApiErrorBodySchema = z.object({
  code: z.string(),
  message: z.string(),
});

export const StockConflictItemSchema = z.object({
  productId: z.string(),
  title: z.string(),
  requested: z.number().int(),
  available: z.number().int(),
});

export const CreateOrderResponseSchema = z.discriminatedUnion("ok", [
  z.object({
    ok: z.literal(true),
    data: z.object({
      clientSecret: z.string(),
      orderId: z.string(),
    }),
  }),
  z.object({
    ok: z.literal(false),
    error: ApiErrorBodySchema.extend({
      items: z.array(StockConflictItemSchema).optional(),
    }),
  }),
]);

export const AddressResponseSchema = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), data: z.object({ address: AddressDtoSchema }) }),
  z.object({ ok: z.literal(false), error: ApiErrorBodySchema }),
]);

export const CartItemListResponseSchema = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), data: z.object({ items: z.array(CartItemDtoSchema) }) }),
  z.object({ ok: z.literal(false), error: ApiErrorBodySchema }),
]);

export const CartItemResponseSchema = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), data: z.object({ item: CartItemDtoSchema }) }),
  z.object({ ok: z.literal(false), error: ApiErrorBodySchema }),
]);

export const ConvertEnquiryResponseSchema = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), data: z.object({ orderId: z.string() }) }),
  z.object({ ok: z.literal(false), error: ApiErrorBodySchema }),
]);

export const BulkEnquiryDetailResponseSchema = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), data: z.object({ enquiry: BulkEnquiryDtoSchema }) }),
  z.object({ ok: z.literal(false), error: ApiErrorBodySchema }),
]);

export const OrderResponseSchema = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), data: z.object({ order: OrderDtoSchema }) }),
  z.object({ ok: z.literal(false), error: ApiErrorBodySchema }),
]);

/**
 * Privacy-safe first-name helper for seller-facing enquiry & order views.
 * Never returns an email address or full name.
 */
export function maskCustomerFirstName(displayName?: string | null): string {
  const trimmed = (displayName ?? "").trim();
  if (!trimmed || trimmed.includes("@")) return "Customer";
  const first = trimmed.split(/\s+/)[0];
  return first && first.length > 0 ? first : "Customer";
}

/**
 * Privacy-safe display name (first name + last initial, e.g. "Amara T.") for
 * order detail and chat views. Never exposes email addresses or full last names.
 */
export function maskPartyDisplayName(
  displayName?: string | null,
  fallback = "User",
): string {
  const trimmed = (displayName ?? "").trim();
  if (!trimmed || trimmed.includes("@")) return fallback;
  const parts = trimmed.split(/\s+/);
  if (parts.length === 1) return parts[0] ?? fallback;
  return `${parts[0] ?? fallback} ${(parts[1] ?? "").charAt(0)}.`;
}

export type AddressListResponse = { ok: true; data: { addresses: AddressDto[] } };
export type AddressResponse = { ok: true; data: { address: AddressDto } };
export type CartItemListResponse = { ok: true; data: { items: CartItemDto[] } };
export type OrderResponse = { ok: true; data: { order: OrderDto } };
export type BulkEnquiryListResponse = { ok: true; data: { enquiries: BulkEnquiryDto[] } };
export type BulkEnquiryDetailResponse = { ok: true; data: { enquiry: BulkEnquiryDto } };

// ── U26: Order action schemas ─────────────────────────────────────────────────

export const MarkShippedInputSchema = z.object({
  carrier: z.string().trim().min(1).max(100),
  trackingNumber: z.string().trim().min(1).max(100),
});
export type MarkShippedInput = z.infer<typeof MarkShippedInputSchema>;

export const UpdateOrderTrackingInputSchema = MarkShippedInputSchema;
export type UpdateOrderTrackingInput = z.infer<typeof UpdateOrderTrackingInputSchema>;

export const RequestReturnInputSchema = z.object({
  reason: z.string().trim().min(10).max(1000),
});
export type RequestReturnInput = z.infer<typeof RequestReturnInputSchema>;

export const ReportOrderInputSchema = z.object({
  description: z.string().trim().min(10).max(2000),
});
export type ReportOrderInput = z.infer<typeof ReportOrderInputSchema>;

export const OrderCancelInputSchema = z.object({
  reason: z.string().trim().max(500).optional(),
});
export type OrderCancelInput = z.infer<typeof OrderCancelInputSchema>;

export const DeclineReturnInputSchema = z.object({
  declineReason: z.string().trim().min(10).max(500),
});
export type DeclineReturnInput = z.infer<typeof DeclineReturnInputSchema>;

// ── U26: Message / conversation DTOs ─────────────────────────────────────────

export const MessageDtoSchema = z.object({
  id: z.string(),
  conversationId: z.string(),
  senderId: z.string(),
  senderName: z.string(),
  body: z.string().nullable(),
  redacted: z.boolean(),
  createdAt: z.string(),
});
export type MessageDto = z.infer<typeof MessageDtoSchema>;

export const ConversationDtoSchema = z.object({
  id: z.string(),
  orderId: z.string(),
  messages: z.array(MessageDtoSchema),
  createdAt: z.string(),
});
export type ConversationDto = z.infer<typeof ConversationDtoSchema>;

export const SendMessageInputSchema = z.object({
  body: z.string().trim().min(1).max(2000),
});
export type SendMessageInput = z.infer<typeof SendMessageInputSchema>;

// ── U26: API response schemas ─────────────────────────────────────────────────

export const OrderActionResponseSchema = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true) }),
  z.object({ ok: z.literal(false), error: ApiErrorBodySchema }),
]);

export const UpdateOrderTrackingResponseSchema = z.discriminatedUnion("ok", [
  z.object({
    ok: z.literal(true),
    data: z.object({
      trackingCarrier: z.string(),
      trackingNumber: z.string(),
    }),
  }),
  z.object({ ok: z.literal(false), error: ApiErrorBodySchema }),
]);

export const OrderConversationResponseSchema = z.discriminatedUnion("ok", [
  z.object({
    ok: z.literal(true),
    data: z.object({
      conversationId: z.string(),
      orderId: z.string(),
      messages: z.array(MessageDtoSchema),
      createdAt: z.string(),
    }),
  }),
  z.object({ ok: z.literal(false), error: ApiErrorBodySchema }),
]);

export const SendMessageResponseSchema = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), data: z.object({ message: MessageDtoSchema }) }),
  z.object({ ok: z.literal(false), error: ApiErrorBodySchema }),
]);

export const PollMessagesResponseSchema = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), data: z.object({ messages: z.array(MessageDtoSchema) }) }),
  z.object({ ok: z.literal(false), error: ApiErrorBodySchema }),
]);
