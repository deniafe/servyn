"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { Search } from "lucide-react";

export interface AdminVendorRow {
  id: string;
  userId: string;
  businessName: string;
  slug: string;
  ownerEmail: string;
  verificationStatus: string;
  listingCount: number;
  bookingCount: number;
  joinedAt: string; // ISO
  isSuspended: boolean;
  isSeller: boolean;
  stripeAccountId: string | null;
}

interface Props {
  vendors: AdminVendorRow[];
  totalCount: number;
}

const VERIFY_PILL: Record<string, string> = {
  verified: "bg-mint text-mint-d",
  pending: "bg-butter text-butter-d",
  rejected: "bg-blush text-blush-d",
  unverified: "bg-surface-2 text-mut",
  suspended: "bg-blush text-blush-d",
};

const STATUS_FILTERS = [
  { label: "All", value: "all" },
  { label: "Pending", value: "pending" },
  { label: "Suspended", value: "suspended" },
];

export function AdminVendorListClient({ vendors, totalCount }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const activeStatus = searchParams.get("status") ?? "all";
  const activeQ = searchParams.get("q") ?? "";
  const [q, setQ] = React.useState(activeQ);

  function pushParams(updates: Record<string, string>) {
    const params = new URLSearchParams(searchParams.toString());
    Object.entries(updates).forEach(([k, v]) => {
      if (v) params.set(k, v);
      else params.delete(k);
    });
    router.push(`${pathname}?${params.toString()}`);
  }

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    pushParams({ q, status: activeStatus !== "all" ? activeStatus : "" });
  }

  return (
    <div>
      {/* Filter bar */}
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1 rounded-full border border-line bg-surface p-1">
          {STATUS_FILTERS.map((f) => (
            <button
              key={f.value}
              onClick={() => pushParams({ status: f.value !== "all" ? f.value : "", q: activeQ })}
              className={`rounded-full px-3 py-1 text-[13px] font-medium transition-colors ${
                activeStatus === f.value
                  ? "bg-leaf-900 text-cream"
                  : "text-ink-2 hover:bg-surface-2"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <form onSubmit={handleSearch} className="flex items-center gap-2">
          <div className="flex h-9 items-center gap-2 rounded-md border border-line-2 bg-surface-2 px-3 focus-within:border-gold-500 focus-within:bg-surface">
            <Search className="size-3.5 text-mut" aria-hidden />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search business name or email…"
              className="w-56 bg-transparent text-[13px] text-ink outline-none placeholder:text-mut"
            />
          </div>
          <button
            type="submit"
            className="rounded-full border border-line-2 bg-surface-2 px-3 py-1.5 text-[12.5px] font-medium text-ink-2 hover:bg-surface hover:text-ink"
          >
            Search
          </button>
        </form>
        <span className="ml-auto text-[12.5px] text-mut">{totalCount} vendors</span>
      </div>

      {vendors.length === 0 ? (
        <div className="rounded-lg border border-dashed border-line bg-surface py-16 text-center shadow-soft">
          <p className="font-serif text-[1.1rem] font-semibold text-ink">No vendors found</p>
          <p className="mt-1 text-[13.5px] text-mut">Try adjusting your search or filter.</p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-lg border border-line bg-surface shadow-soft">
          <table className="w-full text-[13.5px]">
            <thead>
              <tr className="bg-leaf-900">
                {["Business", "Owner email", "Verification", "Bookings", "Joined"].map((h) => (
                  <th
                    key={h}
                    className="px-4 py-3 text-left text-[11px] font-bold uppercase tracking-[0.08em] text-gold-300"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {vendors.map((v, i) => (
                <tr
                  key={v.id}
                  className={`border-b border-line last:border-0 ${i % 2 === 1 ? "bg-surface-2" : "bg-surface"}`}
                >
                  <td className="px-4 py-3">
                    <Link
                      href={`/admin/vendors/${v.id}`}
                      className="font-semibold text-leaf-700 hover:underline"
                    >
                      {v.businessName}
                    </Link>
                    {v.isSuspended && (
                      <span className="ml-2 rounded-full bg-blush px-2 py-0.5 text-[10.5px] font-semibold text-blush-d">
                        Suspended
                      </span>
                    )}
                    {v.isSeller && (
                      <span className="ml-1 rounded-full bg-sky px-2 py-0.5 text-[10.5px] font-semibold text-sky-d">
                        Seller
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-ink-2">{v.ownerEmail}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold capitalize ${VERIFY_PILL[v.verificationStatus] ?? "bg-surface-2 text-mut"}`}
                    >
                      {v.verificationStatus}
                    </span>
                  </td>
                  <td className="px-4 py-3 tabular-nums text-ink-2">{v.bookingCount}</td>
                  <td className="px-4 py-3 text-mut" suppressHydrationWarning>
                    {new Date(v.joinedAt).toLocaleDateString("en-GB", {
                      timeZone: "Europe/London",
                    })}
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
