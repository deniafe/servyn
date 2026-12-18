"use client";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle, Package, ShoppingBag, Store, TrendingUp } from "lucide-react";
import type { ProductDto } from "@servyn/shared";
import { VendorAiCoachCard } from "@/components/vendor/VendorAiCoachCard";

interface Props {
  storefrontName: string;
  initialProducts: ProductDto[];
}

export function SellerDashboardHomeClient({
  storefrontName,
  initialProducts,
}: Props) {
  const active = initialProducts.filter((p) => p.listingStatus === "active");
  const draft = initialProducts.filter(
    (p) => p.listingStatus === "draft" || p.listingStatus === "paused",
  );
  const lowStock = initialProducts.filter(
    (p) => p.listingStatus !== "deleted" && p.stock <= 5,
  );

  const stockValue = active.reduce((sum, p) => sum + p.priceMinor * p.stock, 0);
  const stockValueGBP = (stockValue / 100).toLocaleString("en-GB", {
    style: "currency",
    currency: "GBP",
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-[22px] bg-leaf-900 p-6 text-cream shadow-lift sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-gold-200 px-3 py-1 text-[11.5px] font-bold text-gold-ink">
              <Store className="size-3.5" aria-hidden="true" />
              Product seller
            </span>
            <h1 className="mt-3 font-serif text-2xl font-semibold text-cream sm:text-3xl">
              {storefrontName}
            </h1>
            <p className="mt-1 text-sm text-cream-75">
              Manage your African products listings and storefront.
            </p>
          </div>
          <Link
            href="/seller/products/new"
            className="inline-flex items-center gap-2 rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-5 py-2.5 text-sm font-semibold text-gold-ink shadow-gold transition-all hover:brightness-105 active:scale-[0.98]"
          >
            <Package className="size-4" aria-hidden="true" />
            Add product
          </Link>
        </div>

        {/* Stats */}
        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          <div className="rounded-lg border border-cream/10 bg-cream/5 p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-cream-60">
              Total listings
            </p>
            <p className="mt-1 font-serif text-2xl font-semibold tabular-nums text-cream">
              {initialProducts.length}
            </p>
            <p className="mt-0.5 text-[11px] text-cream-60">All statuses</p>
          </div>
          <div className="rounded-lg border border-cream/10 bg-cream/5 p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-cream-60">
              Active
            </p>
            <p className="mt-1 font-serif text-2xl font-semibold tabular-nums text-gold-300">
              {active.length}
            </p>
            <p className="mt-0.5 text-[11px] text-cream-60">
              {draft.length > 0 ? `${draft.length} in draft / paused` : "All published"}
            </p>
          </div>
          <div className="rounded-lg border border-cream/10 bg-cream/5 p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-cream-60">
              Stock value
            </p>
            <p className="mt-1 font-serif text-2xl font-semibold tabular-nums text-cream">
              {stockValueGBP}
            </p>
            <p className="mt-0.5 text-[11px] text-cream-60">Active listings × retail price</p>
          </div>
        </div>
      </div>

      {/* Low-stock alert */}
      {lowStock.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-gold-300 bg-butter/40 px-5 py-3.5 text-[13px] text-butter-d">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
            <span>
              <strong>{lowStock.length}</strong> product{lowStock.length === 1 ? " is" : "s are"} low or out of stock:{" "}
              {lowStock.slice(0, 3).map((p) => `${p.title} (${p.stock})`).join(", ")}
              {lowStock.length > 3 ? "…" : ""}
            </span>
          </div>
          <Link href="/seller/products" className="font-semibold underline">
            Manage stock
          </Link>
        </div>
      )}

      {/* Quick nav */}
      <VendorAiCoachCard role="seller" />

      <div className="grid gap-4 sm:grid-cols-3">
        <Link
          href="/seller/products"
          className="group flex items-center gap-4 rounded-[22px] border border-line bg-surface p-5 shadow-soft transition-all hover:border-line-2 hover:shadow-lift"
        >
          <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-leaf-50">
            <Package className="size-5 text-leaf-700" aria-hidden="true" />
          </span>
          <div>
            <p className="text-sm font-semibold text-ink">My products</p>
            <p className="text-[11px] text-mut">Create, edit, and manage listings</p>
          </div>
        </Link>

        <Link
          href="/seller/orders"
          className="group flex items-center gap-4 rounded-[22px] border border-line bg-surface p-5 shadow-soft transition-all hover:border-line-2 hover:shadow-lift"
          aria-label="Orders"
        >
          <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-sky/60">
            <ShoppingBag className="size-5 text-sky-d" aria-hidden="true" />
          </span>
          <div>
            <p className="text-sm font-semibold text-ink">Orders</p>
            <p className="text-[11px] text-mut">Manage incoming customer orders and dispatch</p>
          </div>
        </Link>

        <Link
          href="/vendor/earnings"
          className="group flex items-center gap-4 rounded-[22px] border border-line bg-surface p-5 shadow-soft transition-all hover:border-line-2 hover:shadow-lift"
          aria-label="Payouts"
        >
          <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-butter/60">
            <TrendingUp className="size-5 text-butter-d" aria-hidden="true" />
          </span>
          <div>
            <p className="text-sm font-semibold text-ink">Payouts</p>
            <p className="text-[11px] text-mut">Track protected payments and payouts</p>
          </div>
        </Link>
      </div>

      {/* Empty state */}
      {initialProducts.length === 0 && (
        <div className="rounded-[22px] border border-line bg-surface p-10 text-center shadow-soft">
          <Package className="mx-auto size-10 text-mut" aria-hidden="true" />
          <h2 className="mt-4 font-serif text-xl font-semibold text-ink">No products yet</h2>
          <p className="mt-2 text-sm text-mut">
            Add your first African product listing to appear in the marketplace.
          </p>
          <Link
            href="/seller/products/new"
            className="mt-5 inline-flex items-center gap-2 rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-5 py-2.5 text-sm font-semibold text-gold-ink shadow-gold hover:brightness-105"
          >
            <Package className="size-4" aria-hidden="true" />
            Add your first product
          </Link>
        </div>
      )}
    </div>
  );
}
