"use client";

import * as React from "react";
import { Dialog } from "radix-ui";
import { X, AlertTriangle, Eye } from "lucide-react";
import { toast } from "@/lib/toast";

interface ConversationMessage {
  id: string;
  senderId: string;
  body: string | null;
  redacted: boolean;
  createdAt: string;
}

interface ConversationData {
  conversationId: string;
  bookingId: string | null;
  orderId: string | null;
  retentionHeld: boolean;
  messages: ConversationMessage[];
}

interface Props {
  conversationId: string;
  ticketId?: string;
  trigger?: React.ReactNode;
}

export function AdminReportedConversationSheet({ conversationId, ticketId, trigger }: Props) {
  const [open, setOpen] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [data, setData] = React.useState<ConversationData | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [redacting, setRedacting] = React.useState<string | null>(null);

  async function loadConversation() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/admin/conversations/${conversationId}/view-access`, {
        method: "POST",
      });
      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
        setError(errData.error?.message ?? "Failed to load conversation.");
        return;
      }
      const json = (await res.json()) as { ok: boolean; data: ConversationData };
      if (json.ok) setData(json.data);
    } catch {
      setError("Network error loading conversation.");
    } finally {
      setLoading(false);
    }
  }

  function handleOpenChange(val: boolean) {
    setOpen(val);
    if (val && !data) {
      void loadConversation();
    }
  }

  async function handleRedact(messageId: string, reason: string) {
    setRedacting(messageId);
    try {
      const res = await fetch(`/api/v1/admin/conversations/${conversationId}/redact-message`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messageId, reason }),
      });

      if (!res.ok) {
        toast.error("Failed to redact message.");
        return;
      }

      setData((prev) =>
        prev
          ? {
              ...prev,
              messages: prev.messages.map((m) =>
                m.id === messageId ? { ...m, body: null, redacted: true } : m,
              ),
            }
          : prev,
      );
      toast.success("Message redacted.");
    } catch {
      toast.error("Network error. Please try again.");
    } finally {
      setRedacting(null);
    }
  }

  const linkedRef = data
    ? data.bookingId
      ? { kind: "Booking", id: data.bookingId }
      : data.orderId
        ? { kind: "Order", id: data.orderId }
        : null
    : null;

  return (
    <Dialog.Root open={open} onOpenChange={handleOpenChange}>
      <Dialog.Trigger asChild>
        {trigger ?? (
          <button
            type="button"
            className="inline-flex items-center gap-1.5 rounded-full border border-line-2 px-3 py-1.5 text-[12px] font-semibold text-ink-2 hover:border-leaf-500 hover:bg-leaf-50"
          >
            <Eye className="size-3.5" aria-hidden="true" />
            View conversation
          </button>
        )}
      </Dialog.Trigger>

      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[195] bg-leaf-950/55 backdrop-blur-xs" />
        <Dialog.Content
          className="fixed inset-y-0 right-0 z-[200] flex w-[min(540px,94vw)] flex-col border-l border-line bg-surface shadow-drawer focus:outline-none"
          aria-describedby="conv-sheet-desc"
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-line px-5 py-4">
            <div>
              <Dialog.Title className="font-serif text-[1rem] font-semibold text-ink">
                Reported conversation
              </Dialog.Title>
              <p id="conv-sheet-desc" className="text-[12px] text-mut">
                Access logged. Admin only.
              </p>
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                className="size-8 rounded-full border border-line-2 text-mut hover:bg-surface-2 hover:text-ink"
                aria-label="Close"
              >
                <X className="m-auto size-4" aria-hidden="true" />
              </button>
            </Dialog.Close>
          </div>

          {/* Body */}
          <div className="flex-1 overflow-y-auto p-5">
            {loading && (
              <div className="flex items-center justify-center py-16">
                <div className="size-6 animate-spin rounded-full border-2 border-line border-t-leaf-700" />
              </div>
            )}

            {error && (
              <div className="rounded-lg border border-blush bg-blush/20 p-4">
                <div className="flex items-center gap-2 text-[13px] font-semibold text-blush-d">
                  <AlertTriangle className="size-4" aria-hidden="true" />
                  {error}
                </div>
              </div>
            )}

            {data && (
              <>
                {/* Meta */}
                <div className="mb-4 rounded-md border border-line bg-surface-2 px-4 py-3 text-[12.5px]">
                  {linkedRef && (
                    <p>
                      <span className="font-semibold text-ink">{linkedRef.kind}:</span>{" "}
                      <span className="tabular-nums text-mut">
                        #{linkedRef.id.slice(0, 12).toUpperCase()}
                      </span>
                    </p>
                  )}
                  {data.retentionHeld && (
                    <p className="mt-1 font-semibold text-gold-600">
                      Retention held — conversation will not be auto-purged.
                    </p>
                  )}
                  <p className="mt-1 text-mut">
                    {data.messages.length} message{data.messages.length === 1 ? "" : "s"} (last 50)
                  </p>
                </div>

                {/* Messages */}
                <div className="space-y-3">
                  {data.messages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`rounded-lg border p-3 ${
                        msg.redacted
                          ? "border-line bg-surface-2"
                          : "border-line bg-surface"
                      }`}
                    >
                      <div className="mb-1 flex items-center justify-between gap-2">
                        <span className="tabular-nums text-[11px] text-mut">
                          {msg.senderId.slice(0, 8).toUpperCase()}
                        </span>
                        <span className="text-[11px] text-mut" suppressHydrationWarning>
                          {new Date(msg.createdAt).toLocaleString("en-GB", {
                            timeZone: "Europe/London",
                            day: "numeric",
                            month: "short",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      </div>

                      {msg.redacted ? (
                        <p className="text-[13px] italic text-mut">[Message removed]</p>
                      ) : (
                        <p className="whitespace-pre-wrap text-[13px] text-ink">{msg.body}</p>
                      )}

                      {!msg.redacted && (
                        <div className="mt-2 flex justify-end">
                          <button
                            type="button"
                            onClick={() =>
                              handleRedact(msg.id, "Admin moderation — policy violation")
                            }
                            disabled={redacting === msg.id}
                            className="rounded-full border border-line-2 px-2.5 py-1 text-[11px] font-semibold text-blush-d transition-colors hover:border-blush hover:bg-blush/20 disabled:opacity-50"
                          >
                            {redacting === msg.id ? "Redacting…" : "Redact"}
                          </button>
                        </div>
                      )}
                    </div>
                  ))}

                  {data.messages.length === 0 && (
                    <p className="py-8 text-center text-[13px] text-mut">
                      No messages in this conversation.
                    </p>
                  )}
                </div>
              </>
            )}
          </div>

          {/* Footer */}
          <div className="border-t border-line px-5 py-3">
            <p className="text-[11.5px] text-mut">
              All access to this conversation is logged in the audit trail.
              {ticketId && (
                <> Ticket: <span className="tabular-nums">{ticketId.slice(0, 8).toUpperCase()}</span>.</>
              )}
            </p>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
