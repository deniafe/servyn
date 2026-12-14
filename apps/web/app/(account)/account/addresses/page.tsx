import "server-only";
import { Suspense } from "react";
import type { Metadata } from "next";
import { getDb } from "@servyn/db";
import { createAddressRepository } from "@servyn/domain-identity";
import { asUserId } from "@servyn/core";
import { AddressesClient } from "@/components/account/AddressesClient";
import { requireAuth } from "@/lib/auth";

export const metadata: Metadata = {
  robots: "noindex",
  title: "Saved addresses — Servyn",
};

async function AddressesContent() {
  const session = await requireAuth();
  const repo = createAddressRepository(getDb());
  const addresses = await repo.findAddressesByUserId(asUserId(session.identity.user.id as string));

  return (
    <div className="mx-auto max-w-[700px]">
      <div className="mb-8">
        <p className="mb-1 text-[11px] font-bold uppercase tracking-[0.14em] text-leaf-700">
          Account
        </p>
        <h1 className="font-serif text-[1.6rem] font-semibold text-ink">Saved addresses</h1>
        <p className="mt-1 text-[13.5px] text-mut">
          Delivery addresses for Market orders. Your default address is pre-filled at checkout.
        </p>
      </div>
      <AddressesClient initialAddresses={addresses} />
    </div>
  );
}

export default function AccountAddressesPage() {
  return (
    <Suspense fallback={<div className="mx-auto h-72 max-w-[700px] rounded-lg bg-surface" />}>
      <AddressesContent />
    </Suspense>
  );
}
