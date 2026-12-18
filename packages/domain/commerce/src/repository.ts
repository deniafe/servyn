import "server-only";
import { and, desc, eq, inArray, isNotNull, isNull, ne, sql } from "drizzle-orm";
import type { DbExecutor } from "@servyn/db";
import {
  orders,
  orderItems,
  bulkEnquiries,
  productStockAlerts,
  cartItems,
  type OrderRow,
  type NewOrderRow,
  type OrderItemRow,
  type NewOrderItemRow,
  type BulkEnquiryRow,
  type NewBulkEnquiryRow,
  type ProductStockAlertRow,
  type NewProductStockAlertRow,
  type CartItemRow,
} from "@servyn/db";
import {
  asOrderId,
  asOrderItemId,
  asBulkEnquiryId,
  asPaymentId,
  asProductId,
  asUserId,
  newUlid,
  money,
  type OrderId,
  type OrderItemId,
  type BulkEnquiryId,
  type PaymentId,
  type ProductId,
  type UserId,
  type Money,
} from "@servyn/core";
import {
  OrderStatusSchema,
  DeliveryDetailsSchema,
  BulkEnquiryRequestSchema,
  BulkQuoteLinesSchema,
  type OrderStatus,
  type DeliveryDetails,
  type BulkEnquiryRequest,
  type BulkQuoteLines,
} from "./schema";
import { CartItemSnapshotSchema, type CartItemSnapshot } from "@servyn/shared";

export interface Order {
  id: OrderId;
  customerId: UserId;
  sellerId: UserId;
  status: OrderStatus;
  total: Money;
  delivery: DeliveryDetails;
  paymentId: PaymentId | null;
  paymentIntentId: string | null;
  trackingCarrier: string | null;
  trackingNumber: string | null;
  returnRequestedAt: Date | null;
  returnReason: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface OrderItem {
  id: OrderItemId;
  orderId: OrderId;
  productId: ProductId;
  qty: number;
  unitPrice: Money;
  isBulk: boolean;
  createdAt: Date;
}

export interface ProductStockAlert {
  id: string;
  productId: ProductId;
  email: string;
  userId: UserId | null;
  notifiedAt: Date | null;
  createdAt: Date;
}

export interface CartItem {
  id: string;
  userId: UserId;
  productId: ProductId;
  qty: number;
  unitPriceMinor: number;
  isBulk: boolean;
  snapshot: CartItemSnapshot;
  createdAt: Date;
  updatedAt: Date;
}

export function mapProductStockAlert(row: ProductStockAlertRow): ProductStockAlert {
  return {
    id: row.id,
    productId: asProductId(row.productId),
    email: row.email,
    userId: row.userId !== null && row.userId !== undefined ? asUserId(row.userId) : null,
    notifiedAt: row.notifiedAt ?? null,
    createdAt: row.createdAt,
  };
}

export function mapCartItem(row: CartItemRow): CartItem {
  return {
    id: row.id,
    userId: asUserId(row.userId),
    productId: asProductId(row.productId),
    qty: row.qty,
    unitPriceMinor: row.unitPriceMinor,
    isBulk: row.isBulk,
    snapshot: CartItemSnapshotSchema.parse(row.snapshot),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export interface BulkEnquiry {
  id: BulkEnquiryId;
  customerId: UserId;
  sellerId: UserId;
  productId: ProductId;
  state: "enquired" | "quoted" | "converted" | "declined";
  request: BulkEnquiryRequest;
  quoteLines: BulkQuoteLines | null;
  createdAt: Date;
  updatedAt: Date;
}

export function mapOrder(row: OrderRow): Order {
  return {
    id: asOrderId(row.id),
    customerId: asUserId(row.customerId),
    sellerId: asUserId(row.sellerId),
    status: OrderStatusSchema.parse(row.status),
    total: money(row.totalMinor),
    delivery: DeliveryDetailsSchema.parse(row.delivery),
    paymentId:
      row.paymentId !== null && row.paymentId !== undefined ? asPaymentId(row.paymentId) : null,
    paymentIntentId: row.paymentIntentId ?? null,
    trackingCarrier: row.trackingCarrier ?? null,
    trackingNumber: row.trackingNumber ?? null,
    returnRequestedAt: row.returnRequestedAt ?? null,
    returnReason: row.returnReason ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function mapOrderItem(row: OrderItemRow): OrderItem {
  return {
    id: asOrderItemId(row.id),
    orderId: asOrderId(row.orderId),
    productId: asProductId(row.productId),
    qty: row.qty,
    unitPrice: money(row.unitPriceMinor),
    isBulk: row.isBulk,
    createdAt: row.createdAt,
  };
}

export function mapBulkEnquiry(row: BulkEnquiryRow): BulkEnquiry {
  return {
    id: asBulkEnquiryId(row.id),
    customerId: asUserId(row.customerId),
    sellerId: asUserId(row.sellerId),
    productId: asProductId(row.productId),
    state: row.state,
    request: BulkEnquiryRequestSchema.parse(row.request),
    quoteLines:
      row.quoteLines !== null && row.quoteLines !== undefined
        ? BulkQuoteLinesSchema.parse(row.quoteLines)
        : null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function createCommerceRepository(executor: DbExecutor) {
  return {
    // ─── Orders ──────────────────────────────────────────────────────────────
    async insertOrder(
      data: Omit<NewOrderRow, "id" | "totalMinor" | "delivery"> & {
        total: Money;
        delivery: DeliveryDetails;
      },
    ): Promise<Order> {
      const id = newUlid();
      const [row] = await executor
        .insert(orders)
        .values({ ...data, id, totalMinor: data.total.amountMinor, delivery: data.delivery })
        .returning();
      if (!row) throw new Error("Insert order returned no row");
      return mapOrder(row);
    },

    async findOrderById(id: OrderId): Promise<Order | null> {
      const [row] = await executor.select().from(orders).where(eq(orders.id, id)).limit(1);
      return row ? mapOrder(row) : null;
    },

    async findOrdersByCustomerId(
      customerId: UserId,
      statuses?: ReadonlyArray<OrderStatus>,
    ): Promise<Order[]> {
      const whereClause =
        statuses && statuses.length > 0
          ? and(eq(orders.customerId, customerId), inArray(orders.status, [...statuses]))
          : eq(orders.customerId, customerId);
      const rows = await executor
        .select()
        .from(orders)
        .where(whereClause)
        .orderBy(desc(orders.createdAt));
      return rows.map(mapOrder);
    },

    async updateOrderStatus(
      id: OrderId,
      status: OrderStatus,
      delivery?: DeliveryDetails,
    ): Promise<Order> {
      const [row] = await executor
        .update(orders)
        .set({
          status,
          ...(delivery !== undefined ? { delivery } : {}),
          updatedAt: new Date(),
        })
        .where(eq(orders.id, id))
        .returning();
      if (!row) throw new Error(`Order ${id} not found`);
      return mapOrder(row);
    },

    async updateOrderPaymentIntent(id: OrderId, paymentIntentId: string): Promise<Order> {
      const [row] = await executor
        .update(orders)
        .set({ paymentIntentId, updatedAt: new Date() })
        .where(eq(orders.id, id))
        .returning();
      if (!row) throw new Error(`Order ${id} not found`);
      return mapOrder(row);
    },

    // ─── Order items ─────────────────────────────────────────────────────────
    async insertOrderItem(
      data: Omit<NewOrderItemRow, "id" | "unitPriceMinor"> & { unitPrice: Money },
    ): Promise<OrderItem> {
      const id = newUlid();
      const [row] = await executor
        .insert(orderItems)
        .values({ ...data, id, unitPriceMinor: data.unitPrice.amountMinor })
        .returning();
      if (!row) throw new Error("Insert order item returned no row");
      return mapOrderItem(row);
    },

    async findOrderItemsByOrderId(orderId: OrderId): Promise<OrderItem[]> {
      const rows = await executor.select().from(orderItems).where(eq(orderItems.orderId, orderId));
      return rows.map(mapOrderItem);
    },

    // ─── Bulk enquiries ───────────────────────────────────────────────────────
    async insertBulkEnquiry(
      data: Omit<NewBulkEnquiryRow, "id" | "request" | "quoteLines"> & {
        request: BulkEnquiryRequest;
        quoteLines?: BulkQuoteLines;
      },
    ): Promise<BulkEnquiry> {
      const id = newUlid();
      const [row] = await executor
        .insert(bulkEnquiries)
        .values({
          ...data,
          id,
          request: data.request,
          quoteLines: data.quoteLines ?? null,
        })
        .returning();
      if (!row) throw new Error("Insert bulk enquiry returned no row");
      return mapBulkEnquiry(row);
    },

    async findBulkEnquiriesBySellerId(sellerId: UserId): Promise<BulkEnquiry[]> {
      const rows = await executor
        .select()
        .from(bulkEnquiries)
        .where(eq(bulkEnquiries.sellerId, sellerId));
      return rows.map(mapBulkEnquiry);
    },

    async findBulkEnquiriesByCustomerId(customerId: UserId): Promise<BulkEnquiry[]> {
      const rows = await executor
        .select()
        .from(bulkEnquiries)
        .where(eq(bulkEnquiries.customerId, customerId));
      return rows.map(mapBulkEnquiry);
    },

    async findBulkEnquiryById(id: BulkEnquiryId): Promise<BulkEnquiry | null> {
      const [row] = await executor
        .select()
        .from(bulkEnquiries)
        .where(eq(bulkEnquiries.id, id))
        .limit(1);
      return row ? mapBulkEnquiry(row) : null;
    },

    async updateBulkEnquiryState(
      id: BulkEnquiryId,
      state: BulkEnquiry["state"],
      quoteLines?: BulkQuoteLines,
      requestOverride?: BulkEnquiryRequest,
    ): Promise<BulkEnquiry> {
      const [row] = await executor
        .update(bulkEnquiries)
        .set({
          state,
          updatedAt: new Date(),
          ...(quoteLines !== undefined ? { quoteLines } : {}),
          ...(requestOverride !== undefined ? { request: requestOverride } : {}),
        })
        .where(eq(bulkEnquiries.id, id))
        .returning();
      if (!row) throw new Error(`BulkEnquiry ${id} not found`);
      return mapBulkEnquiry(row);
    },

    // ─── Cart items ───────────────────────────────────────────────────────────
    async upsertCartItem(
      userId: UserId,
      productId: ProductId,
      isBulk: boolean,
      data: { qty: number; unitPriceMinor: number; snapshot: CartItemSnapshot },
    ): Promise<CartItem> {
      const id = newUlid();
      const [row] = await executor
        .insert(cartItems)
        .values({
          id,
          userId,
          productId,
          isBulk,
          qty: data.qty,
          unitPriceMinor: data.unitPriceMinor,
          snapshot: data.snapshot,
        })
        .onConflictDoUpdate({
          target: [cartItems.userId, cartItems.productId, cartItems.isBulk],
          set: {
            qty: data.qty,
            unitPriceMinor: data.unitPriceMinor,
            snapshot: data.snapshot,
            updatedAt: new Date(),
          },
        })
        .returning();
      if (!row) throw new Error("Upsert cart item returned no row");
      return mapCartItem(row);
    },

    async findCartItemsByUserId(userId: UserId): Promise<CartItem[]> {
      const rows = await executor
        .select()
        .from(cartItems)
        .where(eq(cartItems.userId, userId));
      return rows.map(mapCartItem);
    },

    async findCartItemById(id: string): Promise<CartItem | null> {
      const [row] = await executor
        .select()
        .from(cartItems)
        .where(eq(cartItems.id, id))
        .limit(1);
      return row ? mapCartItem(row) : null;
    },

    async removeCartItem(id: string): Promise<void> {
      await executor.delete(cartItems).where(eq(cartItems.id, id));
    },

    async updateCartItemQty(id: string, qty: number): Promise<CartItem> {
      const [row] = await executor
        .update(cartItems)
        .set({ qty, updatedAt: new Date() })
        .where(eq(cartItems.id, id))
        .returning();
      if (!row) throw new Error(`Cart item ${id} not found`);
      return mapCartItem(row);
    },

    async updateOrderDeliveryAndTotal(
      id: OrderId,
      total: Money,
      delivery: DeliveryDetails,
      paymentIntentId: string,
    ): Promise<Order> {
      const [row] = await executor
        .update(orders)
        .set({
          totalMinor: total.amountMinor,
          delivery,
          paymentIntentId,
          updatedAt: new Date(),
        })
        .where(eq(orders.id, id))
        .returning();
      if (!row) throw new Error(`Order ${id} not found`);
      return mapOrder(row);
    },

    async clearCartForUser(userId: UserId): Promise<void> {
      await executor.delete(cartItems).where(eq(cartItems.userId, userId));
    },

    // ─── Product stock alerts (U24) ───────────────────────────────────────────
    async insertStockAlert(
      data: Omit<NewProductStockAlertRow, "id" | "email"> & { email: string },
    ): Promise<ProductStockAlert> {
      const id = newUlid();
      const email = data.email.trim().toLowerCase();
      const inserted = await executor
        .insert(productStockAlerts)
        .values({ ...data, id, email })
        .onConflictDoNothing()
        .returning();
      if (inserted[0]) return mapProductStockAlert(inserted[0]);
      // Idempotent re-registration: return the existing alert row.
      const [existing] = await executor
        .select()
        .from(productStockAlerts)
        .where(
          and(
            eq(productStockAlerts.productId, data.productId),
            sql`lower(${productStockAlerts.email}) = ${email}`,
          ),
        )
        .limit(1);
      if (!existing) throw new Error("Stock alert conflict occurred but existing row was not found");
      return mapProductStockAlert(existing);
    },

    async listUnnotifiedStockAlerts(productId: string): Promise<ProductStockAlert[]> {
      const rows = await executor
        .select()
        .from(productStockAlerts)
        .where(
          and(eq(productStockAlerts.productId, productId), isNull(productStockAlerts.notifiedAt)),
        );
      return rows.map(mapProductStockAlert);
    },

    async markStockAlertsNotified(ids: ReadonlyArray<string>): Promise<number> {
      if (ids.length === 0) return 0;
      const rows = await executor
        .update(productStockAlerts)
        .set({ notifiedAt: new Date() })
        .where(inArray(productStockAlerts.id, [...ids]))
        .returning({ id: productStockAlerts.id });
      return rows.length;
    },

    // ─── New order methods (U26) ──────────────────────────────────────────────

    async findOrdersBySellerId(
      sellerId: UserId,
      statuses?: ReadonlyArray<OrderStatus>,
    ): Promise<Order[]> {
      const whereClause =
        statuses && statuses.length > 0
          ? and(eq(orders.sellerId, sellerId), inArray(orders.status, [...statuses]))
          : eq(orders.sellerId, sellerId);
      const rows = await executor
        .select()
        .from(orders)
        .where(whereClause)
        .orderBy(desc(orders.createdAt));
      return rows.map(mapOrder);
    },

    async updateOrderTracking(
      id: OrderId,
      carrier: string,
      trackingNumber: string,
    ): Promise<Order> {
      const [row] = await executor
        .update(orders)
        .set({
          trackingCarrier: carrier,
          trackingNumber,
          updatedAt: new Date(),
        })
        .where(and(eq(orders.id, id), inArray(orders.status, ["shipped", "delivered"])))
        .returning();
      if (!row) throw new Error(`Order ${id} not found or not shipped`);
      return mapOrder(row);
    },

    async cancelAndRefundOrderIfAllowed(
      id: OrderId,
      allowedStatuses: ReadonlyArray<OrderStatus>,
      delivery: DeliveryDetails,
    ): Promise<Order | null> {
      const [row] = await executor
        .update(orders)
        .set({ status: "refunded", delivery, updatedAt: new Date() })
        .where(and(eq(orders.id, id), inArray(orders.status, [...allowedStatuses])))
        .returning();
      return row ? mapOrder(row) : null;
    },

    async cancelOrderIfAllowed(
      id: OrderId,
      allowedStatuses: ReadonlyArray<OrderStatus>,
      delivery: DeliveryDetails,
    ): Promise<Order | null> {
      const [row] = await executor
        .update(orders)
        .set({ status: "cancelled", delivery, updatedAt: new Date() })
        .where(and(eq(orders.id, id), inArray(orders.status, [...allowedStatuses])))
        .returning();
      return row ? mapOrder(row) : null;
    },

    async acceptReturnAndRefundIfPending(
      id: OrderId,
      delivery: DeliveryDetails,
    ): Promise<Order | null> {
      const [row] = await executor
        .update(orders)
        .set({ status: "refunded", delivery, updatedAt: new Date() })
        .where(
          and(
            eq(orders.id, id),
            isNotNull(orders.returnRequestedAt),
            ne(orders.status, "refunded"),
          ),
        )
        .returning();
      return row ? mapOrder(row) : null;
    },

    async markOrderShipped(id: OrderId, carrier: string, trackingNumber: string, delivery: DeliveryDetails): Promise<Order> {
      const [row] = await executor
        .update(orders)
        .set({
          status: "shipped",
          trackingCarrier: carrier,
          trackingNumber,
          delivery,
          updatedAt: new Date(),
        })
        .where(eq(orders.id, id))
        .returning();
      if (!row) throw new Error(`Order ${id} not found`);
      return mapOrder(row);
    },

    async markOrderDelivered(id: OrderId, delivery: DeliveryDetails): Promise<Order> {
      const [row] = await executor
        .update(orders)
        .set({ status: "delivered", delivery, updatedAt: new Date() })
        .where(eq(orders.id, id))
        .returning();
      if (!row) throw new Error(`Order ${id} not found`);
      return mapOrder(row);
    },

    async cancelOrder(id: OrderId, delivery: DeliveryDetails): Promise<Order> {
      const [row] = await executor
        .update(orders)
        .set({ status: "cancelled", delivery, updatedAt: new Date() })
        .where(eq(orders.id, id))
        .returning();
      if (!row) throw new Error(`Order ${id} not found`);
      return mapOrder(row);
    },

    async markOrderRefunded(id: OrderId, delivery: DeliveryDetails): Promise<Order> {
      const [row] = await executor
        .update(orders)
        .set({ status: "refunded", delivery, updatedAt: new Date() })
        .where(eq(orders.id, id))
        .returning();
      if (!row) throw new Error(`Order ${id} not found`);
      return mapOrder(row);
    },

    async markOrderProcessing(id: OrderId, delivery: DeliveryDetails): Promise<Order> {
      const [row] = await executor
        .update(orders)
        .set({ status: "processing", delivery, updatedAt: new Date() })
        .where(eq(orders.id, id))
        .returning();
      if (!row) throw new Error(`Order ${id} not found`);
      return mapOrder(row);
    },

    async setReturnRequested(id: OrderId, reason: string, delivery: DeliveryDetails): Promise<Order> {
      const [row] = await executor
        .update(orders)
        .set({
          returnRequestedAt: new Date(),
          returnReason: reason,
          delivery,
          updatedAt: new Date(),
        })
        .where(eq(orders.id, id))
        .returning();
      if (!row) throw new Error(`Order ${id} not found`);
      return mapOrder(row);
    },

    async clearReturnRequest(id: OrderId, delivery: DeliveryDetails): Promise<Order> {
      const [row] = await executor
        .update(orders)
        .set({
          returnRequestedAt: null,
          returnReason: null,
          delivery,
          updatedAt: new Date(),
        })
        .where(eq(orders.id, id))
        .returning();
      if (!row) throw new Error(`Order ${id} not found`);
      return mapOrder(row);
    },

    // ─── Product review helpers (U27) ─────────────────────────────────────────

    /**
     * Count of delivered orders that contain at least one item for the given product.
     * Used on the product detail page to show "X sold" alongside reviews.
     */
    async findDeliveredOrderCountByProductId(productId: ProductId): Promise<number> {
      const result = await executor
        .select({ count: sql<string>`COUNT(DISTINCT ${orders.id})` })
        .from(orders)
        .innerJoin(orderItems, eq(orderItems.orderId, orders.id))
        .where(
          and(
            eq(orderItems.productId, productId),
            eq(orders.status, "delivered"),
          ),
        );
      return parseInt(result[0]?.count ?? "0", 10);
    },

    /**
     * Delivered order IDs for a given customer and product, newest first.
     */
    async findDeliveredOrderIdsByCustomerAndProduct(
      customerId: UserId,
      productId: ProductId,
    ): Promise<OrderId[]> {
      const rows = await executor
        .selectDistinct({ id: orders.id, createdAt: orders.createdAt })
        .from(orders)
        .innerJoin(orderItems, eq(orderItems.orderId, orders.id))
        .where(
          and(
            eq(orders.customerId, customerId),
            eq(orders.status, "delivered"),
            eq(orderItems.productId, productId),
          ),
        )
        .orderBy(desc(orders.createdAt));
      return rows.map((row) => asOrderId(row.id));
    },

    // ─── U28: Payment FSM back-link ───────────────────────────────────────────

    /**
     * Atomically attach a Payment row to an Order.
     * Called once at checkout after insertPayment succeeds, giving O(1) reverse lookup.
     */
    async attachPaymentToOrder(orderId: OrderId, paymentId: PaymentId): Promise<void> {
      await executor
        .update(orders)
        .set({ paymentId: String(paymentId), updatedAt: new Date() })
        .where(eq(orders.id, orderId));
    },
  };
}

export type CommerceRepository = ReturnType<typeof createCommerceRepository>;
