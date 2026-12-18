"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { Search } from "lucide-react";

export interface AdminUserRow {
  id: string;
  email: string;
  status: string;
  roles: string[];
  isAdmin: boolean;
  joinedAt: string; // ISO
}

interface Props {
  users: AdminUserRow[];
}

const STATUS_PILL: Record<string, string> = {
  active: "bg-mint text-mint-d",
  suspended: "bg-blush text-blush-d",
  pending: "bg-butter text-butter-d",
};

const ROLE_PILL: Record<string, string> = {
  customer: "bg-sky text-sky-d",
  vendor: "bg-mint text-mint-d",
  seller: "bg-butter text-butter-d",
  admin: "bg-blush text-blush-d",
};

const STATUS_FILTERS = ["all", "active", "suspended"];

export function AdminUserListClient({ users }: Props) {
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

  const filtered = React.useMemo(() => {
    return users.filter((u) => {
      if (activeStatus !== "all" && u.status !== activeStatus) return false;
      return true;
    });
  }, [users, activeStatus]);

  return (
    <div>
      {/* Controls */}
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1 rounded-full border border-line bg-surface p-1">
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
              {s === "all" ? "All" : s}
            </button>
          ))}
        </div>
        <form onSubmit={handleSearch} className="flex items-center gap-2">
          <div className="flex h-9 items-center gap-2 rounded-md border border-line-2 bg-surface-2 px-3 focus-within:border-gold-500 focus-within:bg-surface">
            <Search className="size-3.5 text-mut" aria-hidden />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search by email…"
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

      {filtered.length === 0 ? (
        <div className="rounded-lg border border-dashed border-line bg-surface py-16 text-center shadow-soft">
          <p className="font-serif text-[1.1rem] font-semibold text-ink">No users found</p>
          <p className="mt-1 text-[13.5px] text-mut">
            Try adjusting your search or filter.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-line bg-surface shadow-soft">
          <table className="w-full text-[13.5px]">
            <thead>
              <tr className="bg-leaf-900">
                {["Email", "Roles", "Status", "Joined", ""].map((h) => (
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
              {filtered.map((u, i) => (
                <tr
                  key={u.id}
                  className={`border-b border-line last:border-0 ${i % 2 === 1 ? "bg-surface-2" : "bg-surface"}`}
                >
                  <td className="px-4 py-2.5">
                    <Link
                      href={`/admin/users/${u.id}`}
                      className="font-medium text-leaf-700 hover:text-leaf-900 hover:underline"
                    >
                      {u.email}
                    </Link>
                  </td>
                  <td className="px-4 py-2.5">
                    <div className="flex flex-wrap gap-1">
                      {u.roles.length === 0 ? (
                        <span className="text-mut">—</span>
                      ) : (
                        u.roles.map((role) => (
                          <span
                            key={role}
                            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize ${ROLE_PILL[role] ?? "bg-surface-2 text-mut"}`}
                          >
                            {role}
                          </span>
                        ))
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-2.5">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold capitalize ${STATUS_PILL[u.status] ?? "bg-surface-2 text-mut"}`}
                    >
                      {u.status}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-mut" suppressHydrationWarning>
                    {new Date(u.joinedAt).toLocaleDateString("en-GB", {
                      timeZone: "Europe/London",
                    })}
                  </td>
                  <td className="px-4 py-2.5">
                    <Link
                      href={`/admin/users/${u.id}`}
                      className="text-[12.5px] font-medium text-leaf-700 hover:text-leaf-900"
                    >
                      View →
                    </Link>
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
