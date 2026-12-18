"use client";

import * as React from "react";
import { Dialog } from "radix-ui";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { Search, X } from "lucide-react";
import { extractApiError } from "@/components/admin/admin-fetch";

export interface AdminOrderRow {
  id: string;
  sellerName: string;
  customerEmail: string;
  itemCount: number;
  totalMinor: number;
  status: string;
  paymentState: string | null;
  placedAt: string; // ISO
}

interface Props {
  orders: AdminOrderRow[];
}

const GBP = new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" });

const STATUS_PILL: Record<string, string> = {
  pending: "bg-butter text-butter-d",
  confirmed: "bg-mint text-mint-d",
  shipped: "bg-sky text-sky-d",
  delivered: "bg-mint text-mint-d",
  cancelled: "bg-blush text-blush-d",
  return_requested: "bg-blush text-blush-d",
};

const PAYMENT_PILL: Record<string, string> = {
  held: "bg-butter text-butter-d",
  released: "bg-mint text-mint-d",
  refunded: "bg-sky text-sky-d",
  disputed: "bg-blush text-blush-d",
  processing: "bg-sky text-sky-d",
  requires_payment: "bg-surface-2 text-mut",
};

const STATUS_FILTERS = [
  "all",
  "pending",
  "confirmed",
  "shipped",
  "delivered",
  "cancelled",
  "return_requested",
];

function ForceOrderCancelDialog({ orderId }: { orderId: string }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [reason, setReason] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/admin/orders/${orderId}/force-cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(extractApiError(data, "Request failed"));
      }
      setOpen(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <button className="rounded-full bg-blush px-3 py-1 text-[12.5px] font-medium text-blush-d hover:opacity-90">
          Force cancel
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[240] bg-leaf-950/55 backdrop-blur-xs" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-[240] w-[min(460px,94vw)] -translate-x-1/2 -translate-y-1/2 rounded-lg border border-line bg-surface p-6 shadow-modal">
          <div className="mb-5 flex items-start justify-between">
            <div>
              <Dialog.Title className="font-serif text-[1.1rem] font-semibold text-ink">
                Force cancel order
              </Dialog.Title>
              <Dialog.Description className="mt-0.5 text-[13px] text-mut">
                This will cancel the order and trigger a full refund. A reason is required.
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <button className="ml-4 rounded-md p-1 text-mut hover:text-ink" aria-label="Close">
                <X className="size-4" />
              </button>
            </Dialog.Close>
          </div>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-[12.5px] font-semibold text-ink-2">
                Reason (required)
              </label>
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                rows={3}
                required
                placeholder="Explain why this order is being cancelled…"
                className="w-full rounded-md border border-line-2 bg-surface-2 px-3 py-2 text-[13.5px] text-ink focus:border-gold-500 focus:bg-surface focus:outline-none"
              />
            </div>
            {error && (
              <p className="rounded-md bg-blush px-3 py-2 text-[12.5px] text-blush-d">{error}</p>
            )}
            <div className="flex justify-end gap-2 pt-1">
              <Dialog.Close asChild>
                <button
                  type="button"
                  className="rounded-full border border-line-2 bg-surface-2 px-4 py-2 text-[13px] font-medium text-ink-2 hover:bg-surface hover:text-ink"
                >
                  Cancel
                </button>
              </Dialog.Close>
              <button
                type="submit"
                disabled={loading || !reason}
                className="rounded-full bg-blush px-4 py-2 text-[13px] font-medium text-blush-d hover:opacity-90 disabled:opacity-50"
              >
                {loading ? "Cancelling…" : "Force cancel"}
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function AdminOrderListClient({ orders }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const activeStatus = searchParams.get("status") ?? "all";
  const activeQ = searchParams.get("q") ?? "";
  const [q, setQ] = React.useState(activeQ);

  function pushParams(updates: Record<string, string>) {
    const params = new URLSearchParams(searchParams.toString());
    Object.entries(updates).forEach(([k, v]) => {
      if (v && v !== "all") params.set(k, v);
      else params.delete(k);
    });
    router.push(`${pathname}?${params.toString()}`);
  }

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    pushParams({ q, status: activeStatus });
  }

  return (
    <div>
      {/* Controls */}
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1 overflow-x-auto rounded-full border border-line bg-surface p-1">
          {STATUS_FILTERS.map((s) => (
            <button
              key={s}
              onClick={() => pushParams({ status: s, q: activeQ })}
              className={`whitespace-nowrap rounded-full px-3 py-1 text-[12.5px] font-medium transition-colors ${
                activeStatus === s
                  ? "bg-leaf-900 text-cream"
                  : "text-ink-2 hover:bg-surface-2"
              }`}
            >
              {s === "all" ? "All" : s.replace(/_/g, " ")}
            </button>
          ))}
        </div>
        <form onSubmit={handleSearch} className="flex items-center gap-2">
          <div className="flex h-9 items-center gap-2 rounded-md border border-line-2 bg-surface-2 px-3 focus-within:border-gold-500 focus-within:bg-surface">
            <Search className="size-3.5 text-mut" aria-hidden />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search ID, seller, customer…"
              className="w-48 bg-transparent text-[13px] text-ink outline-none placeholder:text-mut"
            />
          </div>
          <button
            type="submit"
            className="rounded-full border border-line-2 bg-surface-2 px-3 py-1.5 text-[12.5px] font-medium text-ink-2 hover:bg-surface hover:text-ink"
          >
            Search
          </button>
        </form>
      </div>

      {orders.length === 0 ? (
        <div className="rounded-lg border border-dashed border-line bg-surface py-16 text-center shadow-soft">
          <p className="font-serif text-[1.1rem] font-semibold text-ink">No orders found</p>
          <p className="mt-1 text-[13.5px] text-mut">
            Try adjusting your search or filter.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-line bg-surface shadow-soft">
          <table className="w-full text-[13.5px]">
            <thead>
              <tr className="bg-leaf-900">
                {["ID", "Seller", "Customer", "Items", "Total", "Status", "Payment", "Date", ""].map(
                  (h) => (
                    <th
                      key={h}
                      className="px-4 py-3 text-left text-[11px] font-bold uppercase tracking-[0.08em] text-gold-300"
                    >
                      {h}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {orders.map((o, i) => (
                <tr
                  key={o.id}
                  className={`border-b border-line last:border-0 ${i % 2 === 1 ? "bg-surface-2" : "bg-surface"}`}
                >
                  <td className="px-4 py-2.5">
                    <span className="text-[12px] text-ink-2">
                      {o.id.slice(0, 8)}…
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-ink">{o.sellerName}</td>
                  <td className="px-4 py-2.5 text-ink-2">{o.customerEmail}</td>
                  <td className="px-4 py-2.5 tabular-nums text-ink-2">{o.itemCount}</td>
                  <td className="px-4 py-2.5 tabular-nums text-ink">
                    {GBP.format(o.totalMinor / 100)}
                  </td>
                  <td className="px-4 py-2.5">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold capitalize ${STATUS_PILL[o.status] ?? "bg-surface-2 text-mut"}`}
                    >
                      {o.status.replace(/_/g, " ")}
                    </span>
                  </td>
                  <td className="px-4 py-2.5">
                    {o.paymentState ? (
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold capitalize ${PAYMENT_PILL[o.paymentState] ?? "bg-surface-2 text-mut"}`}
                      >
                        {o.paymentState.replace(/_/g, " ")}
                      </span>
                    ) : (
                      <span className="text-mut">—</span>
                    )}
                  </td>
                  <td className="px-4 py-2.5 text-mut" suppressHydrationWarning>
                    {new Date(o.placedAt).toLocaleDateString("en-GB", {
                      timeZone: "Europe/London",
                    })}
                  </td>
                  <td className="px-4 py-2.5">
                    {!["cancelled", "delivered"].includes(o.status) && (
                      <ForceOrderCancelDialog orderId={o.id} />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
