import "server-only";
import Stripe from "stripe";

let _stripe: Stripe | null = null;

/**
 * Lazy singleton Stripe client. One instance per process.
 * Uses the latest stable API version. The client is initialized
 * on first call; subsequent calls return the same instance.
 */
export function getStripeClient(): Stripe {
  if (!_stripe) {
    const key = process.env["STRIPE_SECRET_KEY"];
    if (!key) {
      throw new Error(
        "STRIPE_SECRET_KEY is not set. Add it to your environment variables.",
      );
    }
    _stripe = new Stripe(key, {
      apiVersion: "2026-11-18.endive",
      typescript: true,
    });
  }
  return _stripe;
}
