"use client";

import * as React from "react";
import { toast } from "@/lib/toast";

export interface BlockDto {
  id: string;
  blockedId: string;
  blockedDisplayName: string;
  blockedEmail: string;
  blockedRoles?: Array<"customer" | "vendor" | "seller">;
  createdAt: string;
}

interface Props {
  initialBlocks: BlockDto[];
}

export function BlockedUsersClient({ initialBlocks }: Props) {
  const [blocks, setBlocks] = React.useState<BlockDto[]>(initialBlocks);
  const [unblocking, setUnblocking] = React.useState<string | null>(null);

  async function handleUnblock(block: BlockDto) {
    setUnblocking(block.blockedId);
    try {
      const res = await fetch(`/api/v1/users/${block.blockedId}/block`, {
        method: "DELETE",
      });

      if (!res.ok) {
        toast.error("Failed to unblock user. Please try again.");
        return;
      }

      setBlocks((prev) => prev.filter((b) => b.id !== block.id));
      toast.success(`${block.blockedDisplayName} unblocked.`);
    } catch {
      toast.error("Network error. Please check your connection.");
    } finally {
      setUnblocking(null);
    }
  }

  if (blocks.length === 0) {
    return (
      <div className="rounded-lg border border-line bg-surface-2 p-8 text-center">
        <p className="text-[14px] text-mut">You haven&apos;t blocked anyone.</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {blocks.map((block) => {
        const initials = block.blockedDisplayName
          .split(" ")
          .filter(Boolean)
          .slice(0, 2)
          .map((p) => p[0]?.toUpperCase() ?? "")
          .join("") || "SM";

        return (
          <div
            key={block.id}
            className="flex items-center gap-4 rounded-lg border border-line bg-surface p-4 shadow-soft"
          >
            {/* Avatar */}
            <div
              className="flex size-10 shrink-0 items-center justify-center rounded-full font-serif text-sm font-bold text-gold-ink"
              style={{ background: "var(--sv-grad-avatar)" }}
              aria-hidden="true"
            >
              {initials}
            </div>

            {/* Info */}
            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <p className="truncate text-[14px] font-semibold text-ink">
                  {block.blockedDisplayName}
                </p>
                {(block.blockedRoles ?? ["customer"]).map((role) => (
                  <span
                    key={role}
                    className="rounded-full bg-mint px-2 py-0.5 text-[10.5px] font-semibold capitalize text-mint-d"
                  >
                    {role}
                  </span>
                ))}
              </div>
              <p className="text-[12.5px] text-mut" suppressHydrationWarning>
                Blocked{" "}
                {new Date(block.createdAt).toLocaleDateString("en-GB", {
                  timeZone: "Europe/London",
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                })}
              </p>
            </div>

            {/* Unblock */}
            <button
              type="button"
              onClick={() => handleUnblock(block)}
              disabled={unblocking === block.blockedId}
              className="shrink-0 rounded-full border border-line-2 px-3.5 py-1.5 text-[12.5px] font-semibold text-ink-2 transition-colors hover:border-leaf-500 hover:bg-leaf-50 disabled:opacity-50"
            >
              {unblocking === block.blockedId ? "Unblocking…" : "Unblock"}
            </button>
          </div>
        );
      })}
    </div>
  );
}
