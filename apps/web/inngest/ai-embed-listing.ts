import "server-only";
import { z } from "zod";
import { getLlmProvider } from "@servyn/ai";
import { AppError } from "@servyn/core";
import { getDb } from "@servyn/db";
import { createCatalogRepository, findClosestArea } from "@servyn/domain-catalog";
import { createDiscoveryRepository } from "@servyn/domain-discovery";
import { createLogger } from "@servyn/observability";
import { inngest } from "./client";

const logger = createLogger({ service: "web", module: "inngest.ai-embed-listing" });

const EmbedListingPayloadSchema = z.object({
  serviceId: z.string().min(1),
  vendorId: z.string().min(1),
});

export const aiEmbedListing = inngest.createFunction(
  { id: "ai.embed-listing" },
  { event: "ai/listing.published" },
  async ({ event, step }) => {
    const parsed = EmbedListingPayloadSchema.safeParse(event.data);
    if (!parsed.success) {
      return { skipped: true, reason: "invalid_payload" };
    }

    const { serviceId } = parsed.data;
    const embeddingModel = process.env["AI_EMBEDDING_MODEL"] ?? "text-embedding-3-small";

    const listing = await step.run("fetch-service-for-embedding", async () => {
      const db = getDb();
      const row = await createDiscoveryRepository(db).findServiceForEmbedding(serviceId);
      if (!row || row.listingStatus !== "active") {
        return null;
      }

      const center =
        row.vendorLat !== null && row.vendorLng !== null
          ? { lat: row.vendorLat, lng: row.vendorLng }
          : null;
      const locations = await createCatalogRepository(db).listLocations(true);
      const closest = findClosestArea(locations, center);
      const areaName = closest?.name ?? "Manchester";

      return {
        title: row.title,
        description: row.description ?? "",
        categoryName: row.categoryName,
        areaName,
      };
    });

    if (!listing) {
      return { skipped: true, reason: "service_not_found_or_inactive" };
    }

    const text = `${listing.title}. ${listing.categoryName} in ${listing.areaName}. ${listing.description.slice(0, 500)}`.trim();

    const embedOutcome = await step.run("generate-and-upsert-embedding", async () => {
      try {
        const provider = getLlmProvider();
        const [embedding] = await provider.embed([text]);
        if (!embedding || embedding.length === 0) {
          throw new Error("Empty embedding returned");
        }

        const repo = createDiscoveryRepository(getDb());
        await repo.upsertEmbedding({
          entityType: "service",
          entityId: serviceId,
          model: embeddingModel,
          embedding,
        });

        logger.info("service embedding upserted", {
          serviceId,
          model: embeddingModel,
        });
        return { embedded: true as const };
      } catch (err) {
        if (err instanceof AppError && err.code === "LLM_UNAVAILABLE") {
          logger.warn("skipping embedding — AI provider not configured", { serviceId });
          return { embedded: false as const, reason: "llm_unavailable" as const };
        }
        throw err;
      }
    });

    if (!embedOutcome.embedded) {
      return { skipped: true, reason: embedOutcome.reason };
    }

    return { embedded: true, serviceId, model: embeddingModel };
  },
);
