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
    const isLiveSecret = key.startsWith("sk_live_") || key.startsWith("rk_live_");
    const pubKey = process.env["NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY"] ?? "";
    const isTestPub = pubKey.startsWith("pk_test_");
    const isLivePub = pubKey.startsWith("pk_live_");

    if ((isLiveSecret && isTestPub) || (!isLiveSecret && isLivePub && key.startsWith("sk_test_"))) {
      throw new Error(
        "Stripe key mode mismatch: STRIPE_SECRET_KEY and NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY must both be test keys or both be live keys.",
      );
    }
    if (isLiveSecret && process.env["SERVYN_ALLOW_LIVE_STRIPE"] !== "true") {
      throw new Error(
        "Live Stripe secret key is blocked unless SERVYN_ALLOW_LIVE_STRIPE=true is explicitly set.",
      );
    }
    _stripe = new Stripe(key, {
      apiVersion: "2026-11-18.endive",
      typescript: true,
    });
  }
  return _stripe;
}
