/**
 * Delivery fee constants — single source of truth for cart, checkout, and
 * order creation. Amounts in pence (integer).
 */

/** Subtotal threshold above which Standard delivery is free (£50.00). */
export const FREE_DELIVERY_THRESHOLD_MINOR = 5000;

/** Standard delivery fee when below the free threshold (£3.99). */
export const STANDARD_DELIVERY_FEE_MINOR = 399;

/** Express delivery fee (£6.99). */
export const EXPRESS_DELIVERY_FEE_MINOR = 699;

/** Standard delivery estimated days (display only). */
export const STANDARD_DELIVERY_DAYS = "3–5";

/** Express delivery estimated days (display only). */
export const EXPRESS_DELIVERY_DAYS = "1–2";

/**
 * Compute delivery fee in pence.
 * - Standard: free when subtotalMinor >= FREE_DELIVERY_THRESHOLD_MINOR
 * - Express: always EXPRESS_DELIVERY_FEE_MINOR
 */
export function computeDeliveryFee(
  subtotalMinor: number,
  method: "standard" | "express",
): number {
  if (method === "express") return EXPRESS_DELIVERY_FEE_MINOR;
  return subtotalMinor >= FREE_DELIVERY_THRESHOLD_MINOR ? 0 : STANDARD_DELIVERY_FEE_MINOR;
}
