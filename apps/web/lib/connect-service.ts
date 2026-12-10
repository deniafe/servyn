import "server-only";
import type Stripe from "stripe";
import { createVendorRepository } from "@servyn/domain-catalog";
import type { DbExecutor } from "@servyn/db";

// ── Types ─────────────────────────────────────────────────────────────────────

export interface ConnectAccountStatus {
  chargesEnabled: boolean;
  payoutsEnabled: boolean;
  detailsSubmitted: boolean;
  requirementsCurrentlyDue: string[];
}

// ── Factory ───────────────────────────────────────────────────────────────────

/**
 * Stripe Connect operations. Injected with the Stripe client and DB executor
 * so domain packages stay free of external service dependencies (arch §6, AD-01).
 */
export function createConnectService(stripe: Stripe, db: DbExecutor) {
  const vendorRepo = createVendorRepository(db);

  return {
    async getOrCreateExpressAccount(vendorId: string, email: string): Promise<string> {
      const vendor = await vendorRepo.findVendorProfileById(vendorId);
      if (!vendor) throw new Error(`Vendor ${vendorId} not found`);

      if (vendor.stripeAccountId) return vendor.stripeAccountId;

      const account = await stripe.accounts.create({
        type: "express",
        country: "GB",
        email,
        capabilities: {
          card_payments: { requested: true },
          transfers: { requested: true },
        },
      });

      await vendorRepo.updateVendorStripeAccountId(vendorId, account.id);
      return account.id;
    },

    async createAccountLink(
      stripeAccountId: string,
      returnUrl: string,
      refreshUrl: string,
    ): Promise<string> {
      const link = await stripe.accountLinks.create({
        account: stripeAccountId,
        refresh_url: refreshUrl,
        return_url: returnUrl,
        type: "account_onboarding",
      });
      return link.url;
    },

    async retrieveAccountStatus(stripeAccountId: string): Promise<ConnectAccountStatus> {
      const account = await stripe.accounts.retrieve(stripeAccountId);
      return {
        chargesEnabled: account.charges_enabled,
        payoutsEnabled: account.payouts_enabled,
        detailsSubmitted: account.details_submitted,
        requirementsCurrentlyDue: account.requirements?.currently_due ?? [],
      };
    },

    async updateCachedConnectStatus(
      vendorId: string,
      status: ConnectAccountStatus,
    ): Promise<void> {
      await vendorRepo.updateVendorConnectStatus(vendorId, {
        connectChargesEnabled: status.chargesEnabled,
        connectPayoutsEnabled: status.payoutsEnabled,
        connectDetailsSubmitted: status.detailsSubmitted,
      });
    },
  };
}

export type ConnectServiceInstance = ReturnType<typeof createConnectService>;
