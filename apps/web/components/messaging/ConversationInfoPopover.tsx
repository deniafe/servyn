"use client";

import * as React from "react";
import { Ban, Info } from "lucide-react";
import Link from "next/link";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { toast } from "@/lib/toast";

interface Props {
  conversationId: string;
  linkedId: string | null;
  linkedKind: "booking" | "order" | null;
  linkedStatus?: string;
  otherPartyName?: string;
  otherUserId?: string;
  currentUrl?: string;
}

export function ConversationInfoPopover({
  conversationId,
  linkedId,
  linkedKind,
  linkedStatus,
  otherPartyName,
  otherUserId,
  currentUrl,
}: Props) {
  const [blocking, setBlocking] = React.useState(false);

  async function handleBlockUser() {
    if (!otherUserId || blocking) return;
    setBlocking(true);
    try {
      const res = await fetch(`/api/v1/users/${encodeURIComponent(otherUserId)}/block`, {
        method: "POST",
      });
      if (!res.ok) {
        toast.error("Could not block user. Please try again.");
        return;
      }
      toast.success("User blocked. Manage blocked users in Privacy settings.");
    } catch {
      toast.error("Network error while blocking user.");
    } finally {
      setBlocking(false);
    }
  }
  const reportUrl =
    `/report?kind=message&id=${encodeURIComponent(conversationId)}` +
    (currentUrl ? `&returnUrl=${encodeURIComponent(currentUrl)}` : "");

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label="Conversation info"
          className="inline-flex size-8 items-center justify-center rounded-full border border-line-2 text-mut transition-colors hover:border-leaf-400 hover:bg-leaf-50 hover:text-leaf-700"
        >
          <Info className="size-4" aria-hidden="true" />
        </button>
      </PopoverTrigger>

      <PopoverContent
        side="bottom"
        align="end"
        sideOffset={6}
        className="w-[280px] p-4 text-[13px]"
      >
        <div className="mb-3 flex items-center justify-between">
          <p className="text-[13px] font-semibold text-ink">Conversation info</p>
        </div>

        {linkedId && linkedKind && (
          <div className="mb-3 rounded-md border border-line bg-surface-2 px-3 py-2 text-[12.5px]">
            <span className="font-semibold text-ink capitalize">{linkedKind}</span>{" "}
            <span className="tabular-nums text-mut">
              #{linkedId.slice(0, 8).toUpperCase()}
            </span>
            {linkedStatus && (
              <span className="ml-2 rounded-full bg-mint px-1.5 py-0.5 text-[10.5px] font-semibold capitalize text-mint-d">
                {linkedStatus.replace(/_/g, " ")}
              </span>
            )}
          </div>
        )}

        <div className="space-y-2 text-[12.5px] text-mut">
          <p>
            Messages are private to you{otherPartyName ? ` and ${otherPartyName}` : ""}. Servyn
            can access this conversation only if it is reported.
          </p>
          <p>
            Messages in completed bookings and orders are deleted after 90 days.
          </p>
        </div>

        <div className="mt-3 flex flex-col gap-2 border-t border-line pt-3">
          <Link
            href={reportUrl}
            className="text-[12.5px] font-medium text-blush-d hover:text-ink hover:underline"
          >
            Report this conversation →
          </Link>
          {otherUserId && (
            <button
              type="button"
              onClick={() => void handleBlockUser()}
              disabled={blocking}
              className="inline-flex w-fit cursor-pointer items-center gap-1.5 text-[12.5px] font-medium text-blush-d hover:text-ink hover:underline disabled:opacity-50"
            >
              <Ban className="size-3.5" aria-hidden="true" />
              {blocking ? "Blocking…" : `Block ${otherPartyName ?? "user"}`}
            </button>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
