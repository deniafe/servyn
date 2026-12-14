import "server-only";
import type { DbExecutor } from "@servyn/db";
import {
  OrderStatusSchema,
  createCommerceRepository,
  type DeliveryDetails,
  type Order,
  type OrderStatus,
} from "@servyn/domain-commerce";
import { createProductRepository } from "@servyn/domain-catalog";
import { createIdentityRepository } from "@servyn/domain-identity";
import { createPaymentsRepository } from "@servyn/domain-payments";
import { asUserId, asOrderId } from "@servyn/core";
import {
  OrderPaymentStateSchema,
  maskCustomerFirstName,
  maskPartyDisplayName,
  type OrderDto,
  type OrderPaymentState,
} from "@servyn/shared";
import { getStripeClient } from "@/lib/stripe";

/**
 * Append a status history entry to the delivery JSONB.
 * Called in every route handler that transitions order status so the timeline
 * on the order detail page always has accurate timestamps.
 */
export function appendStatusHistory(
  delivery: DeliveryDetails,
  status: string,
): DeliveryDetails {
  return {
    ...delivery,
    statusHistory: [
      ...(delivery.statusHistory ?? []),
      { status, at: new Date().toISOString() },
    ],
  };
}

/**
 * Parse a comma-separated `?status=` query parameter into valid `OrderStatus` values.
 */
export function parseOrderStatusFilter(statusParam: string | null): OrderStatus[] | undefined {
  if (!statusParam) return undefined;
  const valid: OrderStatus[] = [];
  for (const raw of statusParam.split(",")) {
    const parsed = OrderStatusSchema.safeParse(raw.trim());
    if (parsed.success) {
      valid.push(parsed.data);
    }
  }
  return valid.length > 0 ? valid : undefined;
}

/**
 * Issue a full Stripe refund for an order using a deterministic idempotency key.
 */
export async function refundOrderPaymentIntent(
  order: Pick<Order, "id" | "paymentIntentId">,
  scope: "customer-cancel" | "seller-cancel" | "return-accept",
): Promise<void> {
  if (!order.paymentIntentId) return;
  const stripe = getStripeClient();
  await stripe.refunds.create(
    { payment_intent: order.paymentIntentId },
    { idempotencyKey: `order-refund-${scope}-${String(order.id)}` },
  );
}

/**
 * Map a list of `Order` domain objects into `OrderDto[]` with cached product
 * and optional masked customer display-name lookups.
 */
export async function buildOrderDtos(
  db: DbExecutor,
  orders: ReadonlyArray<Order>,
  options?: { includeCustomerDisplayName?: boolean; includePaymentState?: boolean },
): Promise<OrderDto[]> {
  if (orders.length === 0) return [];
  const commerceRepo = createCommerceRepository(db);
  const productRepo = createProductRepository(db);
  const identityRepo = options?.includeCustomerDisplayName
    ? createIdentityRepository(db)
    : null;
  const paymentsRepo = options?.includePaymentState
    ? createPaymentsRepository(db)
    : null;

  const productCache = new Map<string, { title: string; image: string | null }>();
  const customerNameCache = new Map<string, string>();

  const getProductSummary = async (productId: string) => {
    const cached = productCache.get(productId);
    if (cached) return cached;
    const product = await productRepo.findProductById(productId).catch(() => null);
    const summary = {
      title: product?.title ?? "Product",
      image: product?.images?.[0]?.url ?? null,
    };
    productCache.set(productId, summary);
    return summary;
  };

  const getCustomerName = async (customerId: string): Promise<string> => {
    const cached = customerNameCache.get(customerId);
    if (cached) return cached;
    if (!identityRepo) return "Customer";
    const profile = await identityRepo
      .findCustomerProfileByUserId(asUserId(customerId))
      .catch(() => null);
    const masked = maskCustomerFirstName(profile?.displayName);
    customerNameCache.set(customerId, masked);
    return masked;
  };

  return Promise.all(
    orders.map(async (order) => {
      const rawItems = await commerceRepo.findOrderItemsByOrderId(order.id);
      const items = await Promise.all(
        rawItems.map(async (item) => {
          const summary = await getProductSummary(String(item.productId));
          return {
            id: String(item.id),
            productId: String(item.productId),
            qty: item.qty,
            unitPriceMinor: item.unitPrice.amountMinor,
            isBulk: item.isBulk,
            title: summary.title,
            image: summary.image,
            createdAt: item.createdAt.toISOString(),
          };
        }),
      );

      const customerDisplayName = options?.includeCustomerDisplayName
        ? await getCustomerName(String(order.customerId))
        : undefined;

      // U28: resolve payment state if requested (only on detail views, not list)
      let paymentState: OrderPaymentState = undefined;
      let paymentId: string | null | undefined = undefined;
      if (paymentsRepo) {
        const payment = await paymentsRepo.findPaymentByOrderId(asOrderId(String(order.id))).catch(() => null);
        const parsedState = OrderPaymentStateSchema.safeParse(payment?.state ?? null);
        paymentState = parsedState.success ? parsedState.data : null;
        paymentId = payment ? String(payment.id) : null;
      }

      return {
        id: String(order.id),
        customerId: String(order.customerId),
        sellerId: String(order.sellerId),
        status: order.status,
        totalMinor: order.total.amountMinor,
        deliveryMinor: order.delivery.deliveryMinor ?? 0,
        deliveryMethod: order.delivery.deliveryMethod ?? "standard",
        delivery: {
          fullName: order.delivery.fullName,
          addressLine1: order.delivery.addressLine1,
          addressLine2: order.delivery.addressLine2,
          city: order.delivery.city,
          postcode: order.delivery.postcode,
          country: order.delivery.country,
          phone: order.delivery.phone,
        },
        trackingCarrier: order.trackingCarrier ?? null,
        trackingNumber: order.trackingNumber ?? null,
        returnRequestedAt: order.returnRequestedAt?.toISOString() ?? null,
        returnReason: order.returnReason ?? null,
        statusHistory: order.delivery.statusHistory ?? [],
        ...(customerDisplayName ? { customerDisplayName } : {}),
        ...(paymentState !== undefined ? { paymentState } : {}),
        ...(paymentId !== undefined ? { paymentId } : {}),
        items,
        createdAt: order.createdAt.toISOString(),
        updatedAt: order.updatedAt.toISOString(),
      };
    }),
  );
}

export async function buildOrderDto(
  db: DbExecutor,
  order: Order,
  options?: { includeCustomerDisplayName?: boolean; includePaymentState?: boolean },
): Promise<OrderDto> {
  const [dto] = await buildOrderDtos(db, [order], options);
  if (!dto) throw new Error("Failed to build OrderDto");
  return dto;
}

/**
 * Privacy-safe sender name resolution for order chat.
 * Never exposes email addresses or full last names.
 */
export async function resolveOrderChatSenderName(
  db: DbExecutor,
  senderId: string,
  currentUserId: string,
  cache?: Map<string, string>,
): Promise<string> {
  if (senderId === currentUserId) return "You";
  const cached = cache?.get(senderId);
  if (cached) return cached;

  const identityRepo = createIdentityRepository(db);
  const profile = await identityRepo
    .findCustomerProfileByUserId(asUserId(senderId))
    .catch(() => null);
  const name = maskPartyDisplayName(profile?.displayName, "User");
  cache?.set(senderId, name);
  return name;
}
