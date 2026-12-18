"use client";
import Link from "next/link";
import { CheckCircle, ChevronDown, ChevronUp, Package } from "lucide-react";
import * as React from "react";
import { useCart } from "@/components/home/CartProvider";
import type { OrderDto } from "@servyn/shared";
import { formatPence } from "@/lib/format-pence";
import {
  STANDARD_DELIVERY_DAYS,
  EXPRESS_DELIVERY_DAYS,
} from "@/lib/delivery";

interface Props {
  order: OrderDto;
}

function estimatedDelivery(method: string): string {
  const days =
    method === "express"
      ? parseInt(EXPRESS_DELIVERY_DAYS.split("–")[1] ?? "2", 10)
      : parseInt(STANDARD_DELIVERY_DAYS.split("–")[1] ?? "5", 10);
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/London",
  });
}

export function OrderConfirmationClient({ order }: Props) {
  const [itemsOpen, setItemsOpen] = React.useState(false);
  const { clearCart } = useCart();
  const shortRef = order.id.slice(0, 8).toUpperCase();
  const estimated = estimatedDelivery(order.deliveryMethod);

  React.useEffect(() => {
    // Clear cart state and DB cart after Stripe redirects back to confirmation
    if (order.items.some((i) => !i.isBulk)) {
      clearCart();
    }
  }, [order.items, clearCart]);

  return (
    <div className="mx-auto max-w-[600px]">
      {/* Success hero */}
      <div className="flex flex-col items-center rounded-lg border border-line bg-surface py-10 text-center shadow-soft">
        <span className="flex size-16 items-center justify-center rounded-full bg-leaf-50">
          <CheckCircle className="size-9 text-leaf-700" aria-hidden="true" />
        </span>
        <h1 className="mt-4 font-serif text-[clamp(1.4rem,3vw,1.9rem)] font-semibold leading-tight text-ink">
          Order confirmed
        </h1>
        <p className="mt-2 text-[13.5px] text-mut">
          Thank you for your order. We&apos;ll notify you when it ships.
        </p>
        <p className="mt-3 font-serif text-[18px] font-bold text-leaf-900 tracking-wider">
          #{shortRef}
        </p>
        <p className="mt-1 text-[12.5px] text-mut">
          Estimated delivery by{" "}
          <span className="font-semibold text-ink" suppressHydrationWarning>{estimated}</span>
        </p>
      </div>

      {/* Item summary */}
      <div className="mt-4 rounded-lg border border-line bg-surface shadow-soft">
        <button
          type="button"
          onClick={() => setItemsOpen((o) => !o)}
          className="flex w-full items-center justify-between px-5 py-4 text-left"
          aria-expanded={itemsOpen}
        >
          <span className="flex items-center gap-2 text-[14px] font-semibold text-ink">
            <Package className="size-4.5 text-leaf-700" aria-hidden="true" />
            {order.items.length} item{order.items.length !== 1 ? "s" : ""}
          </span>
          {itemsOpen ? (
            <ChevronUp className="size-4 text-mut" />
          ) : (
            <ChevronDown className="size-4 text-mut" />
          )}
        </button>
        {itemsOpen && (
          <ul className="divide-y divide-line border-t border-line px-5 pb-4">
            {order.items.map((item) => (
              <li
                key={item.id}
                className="flex items-center justify-between py-3 text-[13.5px]"
              >
                <span className="text-ink">
                  {item.title}
                  <span className="ml-1.5 text-mut">× {item.qty}</span>
                </span>
                <span className="tabular-nums font-semibold text-ink">
                  {formatPence(item.unitPriceMinor * item.qty)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Delivery address */}
      <div className="mt-4 rounded-lg border border-line bg-surface p-5 shadow-soft">
        <p className="mb-2 text-[12px] font-bold uppercase tracking-[0.12em] text-mut">
          Delivering to
        </p>
        <p className="text-[13.5px] text-ink">{order.delivery.fullName}</p>
        <p className="text-[13.5px] text-mut">
          {order.delivery.addressLine1}
          {order.delivery.addressLine2 ? `, ${order.delivery.addressLine2}` : ""}
        </p>
        <p className="text-[13.5px] text-mut">
          {order.delivery.city}, {order.delivery.postcode}
        </p>
      </div>

      {/* Totals */}
      <div className="mt-4 rounded-lg border border-line bg-surface p-5 shadow-soft text-[13.5px]">
        <div className="flex items-center justify-between text-mut">
          <span>Items subtotal</span>
          <span className="tabular-nums">
            {formatPence(order.totalMinor - order.deliveryMinor)}
          </span>
        </div>
        <div className="flex items-center justify-between text-mut">
          <span>Delivery</span>
          <span className="tabular-nums">
            {order.deliveryMinor === 0 ? (
              <span className="text-leaf-700">Free</span>
            ) : (
              formatPence(order.deliveryMinor)
            )}
          </span>
        </div>
        <div className="mt-2 flex items-baseline justify-between border-t border-line pt-3">
          <span className="text-[15px] font-semibold text-ink">Total paid</span>
          <span className="font-serif text-[22px] font-bold text-ink tabular-nums">
            {formatPence(order.totalMinor)}
          </span>
        </div>
      </div>

      {/* CTAs */}
      <div className="mt-5 flex flex-col gap-3">
        <Link
          href={`/orders/${order.id}`}
          className="inline-flex w-full items-center justify-center rounded-full border border-line bg-surface py-3 text-[13.5px] font-semibold text-ink-2 hover:border-line-2 hover:text-ink"
        >
          Track this order
        </Link>
        <Link
          href="/market"
          className="inline-flex w-full items-center justify-center rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 py-3 text-[13.5px] font-bold text-gold-ink shadow-gold"
        >
          Continue shopping
        </Link>
      </div>
    </div>
  );
}
