import "server-only";
import type { DbExecutor } from "@servyn/db";
import { AppError, money, type BookingId, type Money, type UserId, type VendorId, type QuoteId } from "@servyn/core";
import { createBookingRepository, type Quote } from "./repository";
import type { QuoteLines, QuoteRequest } from "./schema";

export type QuoteState = Quote["state"];

/**
 * Customer submits a quote request for a quote-model service.
 */
export async function createQuoteRequest(
  executor: DbExecutor,
  input: {
    customerId: UserId;
    vendorId: VendorId;
    request: QuoteRequest;
  },
): Promise<Quote> {
  const repo = createBookingRepository(executor);
  return repo.insertQuote({
    customerId: input.customerId,
    vendorId: input.vendorId,
    state: "requested",
    request: input.request,
  });
}

/**
 * Vendor builds (or declines) a quote. Total is the sum of line amounts,
 * computed server-side from integer pence lines — never trusted from the client.
 */
export async function buildQuote(
  executor: DbExecutor,
  input: {
    quoteId: QuoteId;
    vendorId: VendorId;
    lines: QuoteLines;
  },
): Promise<Quote> {
  const repo = createBookingRepository(executor);
  const quote = await repo.findQuoteById(input.quoteId);
  if (!quote) throw new AppError("NOT_FOUND", "Quote not found.", 404);
  if (quote.vendorId !== input.vendorId) {
    throw new AppError("FORBIDDEN", "This quote belongs to another vendor.", 403);
  }
  if (quote.state !== "requested") {
    throw new AppError("CONFLICT", `Quote is already ${quote.state}.`, 409);
  }

  const totalMinor = input.lines.reduce((sum, line) => sum + line.amountMinor, 0);
  const updated = await repo.updateQuote(quote.id, {
    state: "quoted",
    quoteLines: input.lines,
    totalMinor,
  });
  if (!updated) throw new AppError("NOT_FOUND", "Quote not found.", 404);
  return updated;
}

/**
 * Vendor declines a quote request with a reason.
 */
export async function declineQuote(
  executor: DbExecutor,
  input: { quoteId: QuoteId; vendorId: VendorId; reason?: string },
): Promise<Quote> {
  const repo = createBookingRepository(executor);
  const quote = await repo.findQuoteById(input.quoteId);
  if (!quote) throw new AppError("NOT_FOUND", "Quote not found.", 404);
  if (quote.vendorId !== input.vendorId) {
    throw new AppError("FORBIDDEN", "This quote belongs to another vendor.", 403);
  }
  if (quote.state !== "requested" && quote.state !== "quoted") {
    throw new AppError("CONFLICT", `Quote is already ${quote.state}.`, 409);
  }
  const updated = await repo.updateQuote(quote.id, { state: "declined" });
  if (!updated) throw new AppError("NOT_FOUND", "Quote not found.", 404);
  return updated;
}

/**
 * Customer declines a built quote.
 */
export async function customerDeclineQuote(
  executor: DbExecutor,
  input: { quoteId: QuoteId; customerId: UserId },
): Promise<Quote> {
  const repo = createBookingRepository(executor);
  const quote = await repo.findQuoteById(input.quoteId);
  if (!quote) throw new AppError("NOT_FOUND", "Quote not found.", 404);
  if (quote.customerId !== input.customerId) {
    throw new AppError("FORBIDDEN", "This quote belongs to another customer.", 403);
  }
  if (quote.state !== "quoted") {
    throw new AppError("CONFLICT", `Quote is already ${quote.state}.`, 409);
  }
  const updated = await repo.updateQuote(quote.id, { state: "declined" });
  if (!updated) throw new AppError("NOT_FOUND", "Quote not found.", 404);
  return updated;
}

/** Quote total as a Money value (null until the vendor has built lines). */
export function quoteTotal(quote: Quote): Money | null {
  return quote.total !== null ? money(quote.total.amountMinor) : null;
}

/**
 * Customer accepts a built quote. Marks the quote accepted and links the
 * booking; the booking itself is created by the orchestrating layer
 * (same transaction) via createBookingWithEvent.
 */
export async function acceptQuote(
  executor: DbExecutor,
  input: { quoteId: QuoteId; customerId: UserId; bookingId: BookingId },
): Promise<Quote> {
  const repo = createBookingRepository(executor);
  const quote = await repo.findQuoteById(input.quoteId);
  if (!quote) throw new AppError("NOT_FOUND", "Quote not found.", 404);
  if (quote.customerId !== input.customerId) {
    throw new AppError("FORBIDDEN", "This quote belongs to another customer.", 403);
  }
  if (quote.state !== "quoted") {
    throw new AppError("CONFLICT", "Only a built quote can be accepted.", 409);
  }
  if (quote.total === null) {
    throw new AppError("CONFLICT", "This quote has no total yet.", 409);
  }
  const updated = await repo.updateQuote(quote.id, {
    state: "accepted",
    bookingId: input.bookingId,
  });
  if (!updated) throw new AppError("NOT_FOUND", "Quote not found.", 404);
  return updated;
}
