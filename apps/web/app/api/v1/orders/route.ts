import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { getDb, withTransaction } from "@servyn/db";
import { createCommerceRepository } from "@servyn/domain-commerce";
import { createAddressRepository } from "@servyn/domain-identity";
import { createProductRepository, createVendorRepository } from "@servyn/domain-catalog";
import {
  createPaymentsRepository,
  computeFee,
  transitionPayment,
} from "@servyn/domain-payments";
import { createAdminRepository } from "@servyn/domain-admin";
import { createMessagingRepository } from "@servyn/domain-messaging";
import { getFeeConfigFromDb } from "@/lib/fee-config";
import { asUserId, asProductId, asOrderId, asVendorId, money } from "@servyn/core";
import { CreateOrderInputSchema, type StockConflictItem } from "@servyn/shared";
import { createLogger } from "@servyn/observability";
import { enforceRateLimit, appErrorResponse } from "@/lib/api-guard";
import { requireAuth } from "@/lib/auth";
import { getStripeClient } from "@/lib/stripe";
import { computeDeliveryFee } from "@/lib/delivery";
import { buildOrderDtos, parseOrderStatusFilter } from "@/lib/order-status";

const logger = createLogger({ service: "web", module: "api.orders" });

/**
 * Create (or reuse on retry) the Payment row for an order, apply any active seller
 * FeeWaiver, transition `requires_payment → processing` via `intent_created`, and
 * attach the payment ID to the order.
 */
async function createOrderPaymentRecord(
  db: ReturnType<typeof getDb>,
  orderId: ReturnType<typeof asOrderId>,
  sellerId: ReturnType<typeof asUserId>,
  totalMinor: number,
  stripePaymentIntentId: string,
): Promise<void> {
  const paymentsRepo = createPaymentsRepository(db);
  const commerceRepo = createCommerceRepository(db);
  const vendorRepo = createVendorRepository(db);

  const vendorProfile = await vendorRepo.findVendorProfileByUserId(String(sellerId));
  const activeWaiver = vendorProfile
    ? await paymentsRepo.findActiveFeeWaiverForVendor(asVendorId(vendorProfile.id), new Date())
    : null;

  const feeConfig = await getFeeConfigFromDb(createAdminRepository(db));
  const breakdown = computeFee(money(totalMinor), feeConfig, activeWaiver);

  let payment = await paymentsRepo.findPaymentByOrderId(orderId);
  if (!payment) {
    payment = await paymentsRepo.insertPayment({
      orderId,
      bookingId: null,
      stripePaymentIntentId: null,
      amount: breakdown.customerTotal,
      vendorShare: breakdown.vendorShare,
      platformFee: breakdown.platformFee,
      state: "requires_payment",
    });
  }

  if (payment.state === "requires_payment") {
    const nextState = transitionPayment(payment.state, {
      type: "intent_created",
      stripePaymentIntentId,
    });
    await paymentsRepo.updatePaymentState(payment.id, nextState, { stripePaymentIntentId });
  }

  await commerceRepo.attachPaymentToOrder(orderId, payment.id);
}

/** GET /api/v1/orders — list customer's orders; supports ?status= filter */
export async function GET(req: NextRequest): Promise<NextResponse> {
  const session = await requireAuth();

  const statusFilter = parseOrderStatusFilter(req.nextUrl.searchParams.get("status"));

  try {
    const db = getDb();
    const commerceRepo = createCommerceRepository(db);

    const userId = asUserId(session.identity.user.id);
    const allOrders = await commerceRepo.findOrdersByCustomerId(userId, statusFilter);
    const orderDtos = await buildOrderDtos(db, allOrders);

    return NextResponse.json({ ok: true, data: { orders: orderDtos } });
  } catch (err) {
    logger.error("orders_list_error", {
      userId: session.identity.user.id,
      error: err instanceof Error ? err.message : String(err),
    });
    return appErrorResponse(err);
  }
}

/** POST /api/v1/orders — create an order and return Stripe PI client secret */
export async function POST(req: NextRequest): Promise<NextResponse> {
  const session = await requireAuth();
  const rl = await enforceRateLimit("bulkEnquiry", session.identity.user.id);
  if (rl) return rl;

  const body: unknown = await req.json().catch(() => ({}));
  const parsed = CreateOrderInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "Please check your checkout details.",
          details: parsed.error.flatten().fieldErrors,
        },
      },
      { status: 400 },
    );
  }

  const userId = asUserId(session.identity.user.id);
  const db = getDb();

  try {
    // 1. Validate address belongs to this user
    const addrRepo = createAddressRepository(db);
    const address = await addrRepo.findAddressById(parsed.data.addressId, userId);
    if (!address) {
      return NextResponse.json(
        { ok: false, error: { code: "NOT_FOUND", message: "Address not found." } },
        { status: 404 },
      );
    }

    // 2. If paying for an existing pending order (e.g. converted bulk enquiry)
    const commerceRepo = createCommerceRepository(db);
    if (parsed.data.orderId) {
      const existingOrder = await commerceRepo.findOrderById(asOrderId(parsed.data.orderId));
      if (!existingOrder || String(existingOrder.customerId) !== String(userId)) {
        return NextResponse.json(
          { ok: false, error: { code: "NOT_FOUND", message: "Order not found." } },
          { status: 404 },
        );
      }
      if (existingOrder.status !== "pending") {
        return NextResponse.json(
          { ok: false, error: { code: "CONFLICT", message: "Order has already been paid or closed." } },
          { status: 409 },
        );
      }

      // U32: Block enforcement — prevent checkout if either party has blocked the other
      const isBlockedForExisting = await createMessagingRepository(db).isBlockedBetween(
        String(userId),
        String(existingOrder.sellerId),
      );
      if (isBlockedForExisting) {
        return NextResponse.json(
          {
            ok: false,
            error: { code: "USER_BLOCKED", message: "You cannot place an order with this seller." },
          },
          { status: 403 },
        );
      }
      const existingItems = await commerceRepo.findOrderItemsByOrderId(existingOrder.id);
      const subtotalMinor = existingItems.reduce(
        (sum, item) => sum + item.unitPrice.amountMinor * item.qty,
        0,
      );
      const deliveryMinor = computeDeliveryFee(subtotalMinor, parsed.data.deliveryMethod);
      const totalMinor = subtotalMinor + deliveryMinor;

      const stripe = getStripeClient();
      const pi = await stripe.paymentIntents.create({
        amount: totalMinor,
        currency: "gbp",
        capture_method: "automatic",
        metadata: {
          kind: "order",
          orderId: String(existingOrder.id),
          customerId: session.identity.user.id,
        },
      });

      await commerceRepo.updateOrderDeliveryAndTotal(
        existingOrder.id,
        money(totalMinor),
        {
          fullName: address.fullName,
          addressLine1: address.line1,
          addressLine2: address.line2,
          city: address.city,
          postcode: address.postcode,
          country: address.country ?? "GB",
          phone: address.phone,
          deliveryMethod: parsed.data.deliveryMethod,
          deliveryMinor,
        },
        pi.id,
      );

      // U28: create Payment row in FSM (requires_payment → processing) for the converted-enquiry path
      await createOrderPaymentRecord(
        db,
        existingOrder.id,
        existingOrder.sellerId,
        totalMinor,
        pi.id,
      );

      return NextResponse.json(
        { ok: true, data: { clientSecret: pi.client_secret, orderId: String(existingOrder.id) } },
        { status: 200 },
      );    }

    // 3. Determine which items to order
    let lineItems: Array<{ productId: string; qty: number; isBulk: boolean }>;

    if (parsed.data.guestItems && parsed.data.guestItems.length > 0) {
      lineItems = parsed.data.guestItems;
    } else {
      const serverItems = await commerceRepo.findCartItemsByUserId(userId);
      if (serverItems.length === 0) {
        return NextResponse.json(
          { ok: false, error: { code: "VALIDATION_ERROR", message: "Your basket is empty." } },
          { status: 400 },
        );
      }
      lineItems = serverItems.map((i) => ({
        productId: String(i.productId),
        qty: i.qty,
        isBulk: i.isBulk,
      }));
    }

    // 3. Load products and check stock server-side (never trust client price)
    const productRepo = createProductRepository(db);
    const conflicts: StockConflictItem[] = [];
    type ResolvedLine = {
      productId: string;
      sellerId: string;
      title: string;
      image: string | null;
      qty: number;
      isBulk: boolean;
      unitPriceMinor: number;
    };
    const resolvedLines: ResolvedLine[] = [];

    for (const line of lineItems) {
      const product = await productRepo.findProductById(line.productId);
      if (!product || product.listingStatus !== "active") {
        conflicts.push({
          productId: line.productId,
          title: product?.title ?? line.productId,
          requested: line.qty,
          available: 0,
        });
        continue;
      }
      if (product.stock < line.qty) {
        conflicts.push({
          productId: line.productId,
          title: product.title,
          requested: line.qty,
          available: product.stock,
        });
        continue;
      }

      // Resolve price server-side
      let unitPriceMinor = product.price.amountMinor;
      if (line.isBulk && product.bulkOptions && product.bulkOptions.length > 0) {
        // Find the highest tier whose minQty <= requested qty
        const eligibleTiers = product.bulkOptions
          .filter((t) => t.minQty <= line.qty)
          .sort((a, b) => b.minQty - a.minQty);
        if (eligibleTiers[0]) {
          unitPriceMinor = eligibleTiers[0].priceMinor;
        }
      }

      resolvedLines.push({
        productId: product.id,
        sellerId: product.sellerId,
        title: product.title,
        image: product.images?.[0]?.url ?? null,
        qty: line.qty,
        isBulk: line.isBulk,
        unitPriceMinor,
      });
    }

    if (conflicts.length > 0) {
      const hasMissingOrSample = conflicts.some((c) => c.title === c.productId);
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "STOCK_CONFLICT",
            message: hasMissingOrSample
              ? "One or more items in your basket are showcase samples or no longer available. Please remove them and try again."
              : "Some items in your basket are out of stock.",
            items: conflicts,
          },
        },
        { status: 409 },
      );
    }

    // 4. Compute totals
    const subtotalMinor = resolvedLines.reduce(
      (sum, l) => sum + l.unitPriceMinor * l.qty,
      0,
    );
    const deliveryMinor = computeDeliveryFee(subtotalMinor, parsed.data.deliveryMethod);
    const totalMinor = subtotalMinor + deliveryMinor;

    // Determine sellerId — single-seller per order for MVP; reject mixed-seller carts explicitly
    const distinctSellers = new Set(resolvedLines.map((l) => l.sellerId));
    if (distinctSellers.size > 1) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "MULTIPLE_SELLERS_NOT_SUPPORTED",
            message: "Please check out items from one seller at a time.",
          },
        },
        { status: 400 },
      );
    }

    const sellerId = resolvedLines[0]?.sellerId;
    if (!sellerId) {
      return NextResponse.json(
        { ok: false, error: { code: "VALIDATION_ERROR", message: "Basket is empty." } },
        { status: 400 },
      );
    }

    // U32: Block enforcement — prevent order creation if either party has blocked the other
    const isBlockedForCart = await createMessagingRepository(db).isBlockedBetween(
      String(userId),
      sellerId,
    );
    if (isBlockedForCart) {
      return NextResponse.json(
        {
          ok: false,
          error: { code: "USER_BLOCKED", message: "You cannot place an order with this seller." },
        },
        { status: 403 },
      );
    }

    // 5. Atomically decrement stock and create order + order items in a transaction
    let orderId = "";
    const txConflicts: StockConflictItem[] = [];
    await withTransaction(async (tx) => {
      const txCommerce = createCommerceRepository(tx);
      const txProducts = createProductRepository(tx);

      for (const line of resolvedLines) {
        const decremented = await txProducts.decrementStock(line.productId, line.qty);
        if (!decremented) {
          const latest = await txProducts.findProductById(line.productId);
          txConflicts.push({
            productId: line.productId,
            title: line.title,
            requested: line.qty,
            available: latest?.stock ?? 0,
          });
        }
      }

      if (txConflicts.length > 0) {
        throw new Error("STOCK_CONFLICT");
      }

      const order = await txCommerce.insertOrder({
        customerId: userId,
        sellerId: asUserId(sellerId),
        status: "pending",
        total: money(totalMinor),
        delivery: {
          fullName: address.fullName,
          addressLine1: address.line1,
          addressLine2: address.line2,
          city: address.city,
          postcode: address.postcode,
          country: address.country ?? "GB",
          phone: address.phone,
          deliveryMethod: parsed.data.deliveryMethod,
          deliveryMinor,
        },
      });

      orderId = order.id;

      for (const line of resolvedLines) {
        await txCommerce.insertOrderItem({
          orderId: order.id,
          productId: asProductId(line.productId),
          qty: line.qty,
          unitPrice: money(line.unitPriceMinor),
          isBulk: line.isBulk,
        });
      }
    }).catch((err: unknown) => {
      if (err instanceof Error && err.message === "STOCK_CONFLICT") {
        return;
      }
      throw err;
    });

    if (txConflicts.length > 0) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "STOCK_CONFLICT",
            message: "Some items in your basket are out of stock.",
            items: txConflicts,
          },
        },
        { status: 409 },
      );
    }

    // 6. Create Stripe Payment Intent after DB transaction succeeds (no orphaned PIs)
    const stripe = getStripeClient();
    const pi = await stripe.paymentIntents.create({
      amount: totalMinor,
      currency: "gbp",
      capture_method: "automatic",
      metadata: {
        kind: "order",
        orderId,
        customerId: session.identity.user.id,
      },
    });

    await commerceRepo.updateOrderPaymentIntent(asOrderId(orderId), pi.id);

    // U28: create Payment row in FSM (requires_payment → processing) atomically with PI — AD-28
    await createOrderPaymentRecord(
      db,
      asOrderId(orderId),
      asUserId(sellerId),
      totalMinor,
      pi.id,
    );

    logger.info("order_created", {
      orderId,
      totalMinor,
      lineCount: resolvedLines.length,
    });

    return NextResponse.json(
      {
        ok: true,
        data: { clientSecret: pi.client_secret, orderId },
      },
      { status: 201 },
    );
  } catch (err) {
    logger.error("order_post_error", {
      userId: session.identity.user.id,
      error: err instanceof Error ? err.message : String(err),
    });
    return appErrorResponse(err);
  }
}
