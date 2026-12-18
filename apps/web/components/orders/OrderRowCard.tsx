"use client";
import Link from "next/link";
import { Package } from "lucide-react";
import type { OrderDto } from "@servyn/shared";
import { formatPence } from "@/lib/format-pence";

interface Props {
  order: OrderDto;
  href: string;
  maskCustomer?: boolean; // seller view: show first name only
}

function statusChip(status: OrderDto["status"]): { label: string; cls: string } {
  switch (status) {
    case "pending":
      return { label: "Pending", cls: "bg-gold-100 text-butter-d border border-gold-300" };
    case "confirmed":
      return { label: "Confirmed", cls: "bg-leaf-50 text-leaf-700" };
    case "processing":
      return { label: "Processing", cls: "bg-leaf-50 text-leaf-700" };
    case "shipped":
      return { label: "Shipped", cls: "bg-sky text-sky-d" };
    case "delivered":
      return { label: "Delivered", cls: "bg-mint text-mint-d" };
    case "completed":
      return { label: "Completed", cls: "bg-mint text-mint-d" };
    case "cancelled":
      return { label: "Cancelled", cls: "bg-line text-mut" };
    case "refunded":
      return { label: "Refunded", cls: "bg-line text-mut" };
    default:
      return { label: status, cls: "bg-line text-mut" };
  }
}

export function OrderRowCard({ order, href, maskCustomer }: Props) {
  const chip = statusChip(order.status);
  const firstItem = order.items[0];
  const shortRef = order.id.slice(0, 8).toUpperCase();

  return (
    <Link
      href={href}
      className="flex items-center gap-4 rounded-lg border border-line bg-surface p-4 shadow-soft transition-all hover:border-line-2 hover:shadow-lift"
    >
      {/* Item thumbnail */}
      <div className="size-10 shrink-0 overflow-hidden rounded-md border border-line bg-surface-2">
        {firstItem?.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={firstItem.image} alt={firstItem.title ?? ""} className="size-full object-cover" />
        ) : (
          <div className="flex size-full items-center justify-center">
            <Package className="size-5 text-mut" aria-hidden="true" />
          </div>
        )}
      </div>

      {/* Order info */}
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="font-serif text-[14px] font-semibold text-ink">#{shortRef}</span>
          <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${chip.cls}`}>
            {chip.label}
          </span>
        </div>
        <p className="mt-0.5 truncate text-[12.5px] text-mut">
          {maskCustomer
            ? (order.customerDisplayName ?? "Customer")
            : (firstItem?.title ?? `${order.items.length} item${order.items.length !== 1 ? "s" : ""}`)}
        </p>
        <p className="text-[11.5px] text-mut" suppressHydrationWarning>
          {new Date(order.createdAt).toLocaleDateString("en-GB", {
            day: "numeric",
            month: "short",
            year: "numeric",
            timeZone: "Europe/London",
          })}
        </p>
      </div>

      {/* Total */}
      <span className="shrink-0 font-serif text-[16px] font-bold tabular-nums text-ink">
        {formatPence(order.totalMinor)}
      </span>
    </Link>
  );
}
