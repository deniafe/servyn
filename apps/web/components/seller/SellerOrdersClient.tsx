"use client";
import * as React from "react";
import { ShoppingBag } from "lucide-react";
import type { OrderDto } from "@servyn/shared";
import { OrderRowCard } from "@/components/orders/OrderRowCard";

type Tab = "new" | "active" | "shipped" | "completed" | "cancelled";

const TABS: { key: Tab; label: string }[] = [
  { key: "new", label: "New" },
  { key: "active", label: "Active" },
  { key: "shipped", label: "Shipped" },
  { key: "completed", label: "Completed" },
  { key: "cancelled", label: "Cancelled" },
];

function filterByTab(orders: OrderDto[], tab: Tab): OrderDto[] {
  switch (tab) {
    case "new":
      return orders.filter((o) => ["pending", "confirmed"].includes(o.status));
    case "active":
      return orders.filter((o) => o.status === "processing");
    case "shipped":
      return orders.filter((o) => o.status === "shipped");
    case "completed":
      return orders.filter((o) => ["delivered", "completed"].includes(o.status));
    case "cancelled":
      return orders.filter((o) => ["cancelled", "refunded"].includes(o.status));
    default:
      return orders;
  }
}

interface Props {
  orders: OrderDto[];
}

export function SellerOrdersClient({ orders }: Props) {
  const [activeTab, setActiveTab] = React.useState<Tab>("new");
  const filtered = filterByTab(orders, activeTab);

  return (
    <div>
      <div className="mb-6">
        <h1 className="font-serif text-[clamp(1.4rem,3vw,1.9rem)] font-semibold text-ink">
          Orders
        </h1>
        <p className="mt-1 text-[13.5px] text-mut">Manage and fulfil your customer orders.</p>
      </div>

      {/* Tabs */}
      <div className="mb-5 flex gap-2 overflow-x-auto">
        {TABS.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key)}
            className={`shrink-0 rounded-full px-4 py-1.5 text-[13px] font-semibold transition-colors ${
              activeTab === tab.key
                ? "bg-leaf-900 text-cream"
                : "border border-line-2 bg-surface-2 text-ink-2 hover:border-line hover:text-ink"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-lg border border-line bg-surface py-16 text-center shadow-soft">
          <ShoppingBag className="mx-auto size-10 text-mut" aria-hidden="true" />
          <p className="mt-3 font-serif text-[1.05rem] font-semibold text-ink">
            No {activeTab} orders
          </p>
          <p className="mt-1 text-[13px] text-mut">
            {activeTab === "new"
              ? "New orders will appear here when customers check out."
              : `You have no ${activeTab} orders at the moment.`}
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {filtered.map((order) => (
            <OrderRowCard
              key={order.id}
              order={order}
              href={`/seller/orders/${order.id}`}
              maskCustomer
            />
          ))}
        </div>
      )}
    </div>
  );
}
