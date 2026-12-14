import "server-only";
import { z } from "zod/v4";
import { getDb } from "@servyn/db";
import { createCatalogRepository, createProductRepository } from "@servyn/domain-catalog";
import { createCommerceRepository, type ProductStockAlert } from "@servyn/domain-commerce";
import { createLogger } from "@servyn/observability";
import { sendEmail } from "@/lib/email";
import { buildBackInStockEmail } from "@/lib/market-emails";
import { inngest } from "./client";

const logger = createLogger({ service: "web", module: "inngest.product-back-in-stock" });

const StockUpdatedPayloadSchema = z.object({
  productId: z.string().min(1),
  prevStock: z.number().int().nonnegative(),
  stock: z.number().int().nonnegative(),
});

/**
 * Inngest function: product.back-in-stock (U24)
 *
 * Triggered by `product/stock.updated` emitted from the seller product PATCH
 * route whenever stock changes. When stock crosses from zero to positive, every
 * un-notified back-in-stock alert for the product receives a Resend email and
 * its row is marked notified exactly once.
 */
export const productBackInStock = inngest.createFunction(
  {
    id: "product.back-in-stock",
    onFailure: async ({ event, error }) => {
      logger.error("product_back_in_stock_failed", {
        runId: event.data.run_id,
        eventId: event.data.event.id,
        error: error.message,
      });
    },
  },
  { event: "product/stock.updated" },
  async ({ event, step }) => {
    const parsed = StockUpdatedPayloadSchema.safeParse(event.data);
    if (!parsed.success) {
      logger.warn("product-back-in-stock received invalid payload", { eventId: event.id });
      return { skipped: true, reason: "invalid_payload" };
    }
    const { productId, prevStock, stock } = parsed.data;
    if (!(prevStock <= 0 && stock > 0)) {
      return { skipped: true, reason: "no_zero_to_positive_crossing" };
    }

    const alerts = await step.run("list-unnotified-alerts", async (): Promise<ProductStockAlert[]> => {
      const db = getDb();
      return createCommerceRepository(db).listUnnotifiedStockAlerts(productId);
    });
    if (alerts.length === 0) {
      return { skipped: true, reason: "no_pending_alerts" };
    }

    const productUrl = await step.run("resolve-product-url", async () => {
      const db = getDb();
      const record = await createProductRepository(db).findProductById(productId);
      if (!record) return null;
      const category = await createCatalogRepository(db).findCategoryById(record.categoryId);
      const appUrl = process.env["NEXT_PUBLIC_APP_URL"] ?? "https://servyn.net";
      return `${appUrl}/market/${category?.slug ?? "market"}/${record.slug}`;
    });

    const sentIds = await step.run("send-back-in-stock-emails", async () => {
      if (!productUrl) return [] as string[];
      const db = getDb();
      const record = await createProductRepository(db).findProductById(productId);
      const productName = record?.title ?? "your awaited item";
      const emailContent = buildBackInStockEmail({ productName, productUrl });
      const deliveredIds: string[] = [];
      for (const alert of alerts) {
        const delivered = await sendEmail({
          to: alert.email,
          subject: emailContent.subject,
          text: emailContent.text,
        });
        if (delivered) deliveredIds.push(alert.id);
      }
      return deliveredIds;
    });

    await step.run("mark-alerts-notified", async () => {
      if (sentIds.length === 0) return;
      const db = getDb();
      await createCommerceRepository(db).markStockAlertsNotified(sentIds);
    });

    logger.info("back-in-stock fan-out complete", {
      productId,
      alerted: alerts.length,
      sentCount: sentIds.length,
    });
    return { alerted: alerts.length, sentCount: sentIds.length, productId };
  },
);
