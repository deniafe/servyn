"use client";
import * as React from "react";
import { z } from "zod/v4";
import { MessageCircle, Send, Sparkles } from "lucide-react";
import {
  OrderConversationResponseSchema,
  PollMessagesResponseSchema,
  SendMessageResponseSchema,
  type MessageDto,
} from "@servyn/shared";
import { ConversationInfoPopover } from "@/components/messaging/ConversationInfoPopover";

interface Props {
  orderId: string;
  currentUserId: string;
  enableAiReplies?: boolean;
}

const ChatRepliesResponseSchema = z.object({
  ok: z.boolean(),
  data: z
    .object({
      suggestions: z.array(
        z.object({
          label: z.string(),
          tone: z.string(),
          body: z.string(),
        }),
      ),
    })
    .optional(),
  error: z.object({ message: z.string().optional() }).optional(),
});

interface ConvData {
  conversationId: string;
  messages: MessageDto[];
}

function mergeUniqueMessages(existing: MessageDto[], incoming: MessageDto[]): MessageDto[] {
  const seen = new Set(existing.map((m) => m.id));
  const merged = [...existing];
  for (const msg of incoming) {
    if (!seen.has(msg.id)) {
      seen.add(msg.id);
      merged.push(msg);
    }
  }
  return merged;
}

export function OrderChatPanel({ orderId, currentUserId, enableAiReplies = false }: Props) {
  const [convData, setConvData] = React.useState<ConvData | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [sending, setSending] = React.useState(false);
  const [inputValue, setInputValue] = React.useState("");
  const [sendError, setSendError] = React.useState<string | null>(null);
  const [aiSuggestions, setAiSuggestions] = React.useState<
    Array<{ label: string; tone: string; body: string }>
  >([]);
  const [aiLoading, setAiLoading] = React.useState(false);
  const [aiError, setAiError] = React.useState<string | null>(null);

  async function handleSuggestReplies() {
    const msgs = (convData?.messages ?? [])
      .filter((m) => Boolean(m.body && !m.redacted))
      .slice(-8)
      .map((m) => ({
        senderRole: m.senderId === currentUserId ? ("provider" as const) : ("customer" as const),
        body: m.body ?? "",
      }));
    if (msgs.length === 0) return;

    setAiLoading(true);
    setAiError(null);
    try {
      const res = await fetch("/api/v1/vendor/ai/chat-replies", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "order", recentMessages: msgs }),
      });
      const raw: unknown = await res.json();
      const parsed = ChatRepliesResponseSchema.safeParse(raw);
      if (!res.ok || !parsed.success || !parsed.data.ok || !parsed.data.data) {
        const msg = parsed.success ? parsed.data.error?.message : undefined;
        setAiError(msg ?? "Could not suggest replies.");
        return;
      }
      setAiSuggestions(parsed.data.data.suggestions);
    } catch {
      setAiError("Could not reach AI assistant.");
    } finally {
      setAiLoading(false);
    }
  }
  const scrollRef = React.useRef<HTMLDivElement>(null);
  const messagesRef = React.useRef<MessageDto[]>([]);

  React.useEffect(() => {
    messagesRef.current = convData?.messages ?? [];
  }, [convData]);

  React.useEffect(() => {
    let cancelled = false;
    async function fetchConversation() {
      try {
        const res = await fetch(`/api/v1/orders/${orderId}/conversation`);
        const raw: unknown = await res.json();
        const parsed = OrderConversationResponseSchema.safeParse(raw);
        if (!cancelled && parsed.success && parsed.data.ok) {
          setConvData({
            conversationId: parsed.data.data.conversationId,
            messages: parsed.data.data.messages,
          });
        }
      } catch {
        // non-fatal
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void fetchConversation();
    return () => {
      cancelled = true;
    };
  }, [orderId]);

  const conversationId = convData?.conversationId ?? null;

  React.useEffect(() => {
    if (!conversationId) return;
    const intervalId = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      const confirmedMsgs = messagesRef.current.filter((m) => !m.id.startsWith("temp-"));
      const lastMsg = confirmedMsgs[confirmedMsgs.length - 1];
      const afterParam = lastMsg ? `?after=${encodeURIComponent(lastMsg.id)}` : "";
      void fetch(`/api/v1/conversations/${conversationId}/messages${afterParam}`)
        .then((r) => r.json())
        .then((raw: unknown) => {
          const parsed = PollMessagesResponseSchema.safeParse(raw);
          if (parsed.success && parsed.data.ok && parsed.data.data.messages.length > 0) {
            const incoming = parsed.data.data.messages;
            setConvData((prev) =>
              prev ? { ...prev, messages: mergeUniqueMessages(prev.messages, incoming) } : prev,
            );
          }
        })
        .catch(() => undefined);
    }, 8000);
    return () => clearInterval(intervalId);
  }, [conversationId]);

  // Scroll to bottom when messages change
  React.useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [convData?.messages.length]);

  async function sendMessage() {
    const body = inputValue.trim();
    if (!body || !convData || sending) return;
    setSending(true);
    setSendError(null);

    const tempId = `temp-${Date.now()}`;
    const optimisticMsg: MessageDto = {
      id: tempId,
      conversationId: convData.conversationId,
      senderId: currentUserId,
      senderName: "You",
      body,
      redacted: false,
      createdAt: new Date().toISOString(),
    };
    setConvData((prev) => (prev ? { ...prev, messages: [...prev.messages, optimisticMsg] } : prev));
    setInputValue("");

    try {
      const res = await fetch(`/api/v1/conversations/${convData.conversationId}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body }),
      });
      const raw: unknown = await res.json();
      const parsed = SendMessageResponseSchema.safeParse(raw);
      if (!parsed.success || !parsed.data.ok) {
        const msg = parsed.success && !parsed.data.ok ? parsed.data.error.message : "Failed to send message.";
        setSendError(msg);
        setConvData((prev) =>
          prev ? { ...prev, messages: prev.messages.filter((m) => m.id !== tempId) } : prev,
        );
        setInputValue(body);
      } else {
        const confirmed = parsed.data.data.message;
        setConvData((prev) =>
          prev
            ? {
                ...prev,
                messages: mergeUniqueMessages(
                  prev.messages.filter((m) => m.id !== tempId),
                  [confirmed],
                ),
              }
            : prev,
        );
      }
    } catch {
      setSendError("Could not send message. Please try again.");
      setConvData((prev) =>
        prev ? { ...prev, messages: prev.messages.filter((m) => m.id !== tempId) } : prev,
      );
      setInputValue(body);
    } finally {
      setSending(false);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    void sendMessage();
  }

  if (loading) {
    return (
      <div className="rounded-lg border border-line bg-surface p-5 shadow-soft">
        <div className="mb-3 flex items-center gap-2">
          <MessageCircle className="size-4.5 text-leaf-700" aria-hidden="true" />
          <span className="text-[14px] font-semibold text-ink">Order chat</span>
        </div>
        <div className="space-y-2">
          {[1, 2].map((i) => (
            <div key={i} className="h-9 animate-pulse rounded-md bg-line" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-line bg-surface shadow-soft">
      <div className="flex items-center justify-between gap-2 border-b border-line px-5 py-3.5">
        <div className="flex items-center gap-2">
          <MessageCircle className="size-4.5 text-leaf-700" aria-hidden="true" />
          <span className="text-[14px] font-semibold text-ink">Order chat</span>
        </div>
        {convData?.conversationId && (
          <ConversationInfoPopover
            conversationId={convData.conversationId}
            linkedId={orderId}
            linkedKind="order"
          />
        )}
      </div>

      {/* Messages */}
      <div
        ref={scrollRef}
        className="flex max-h-[420px] flex-col gap-2 overflow-y-auto px-4 py-3"
      >
        {!convData || convData.messages.length === 0 ? (
          <p className="py-6 text-center text-[13px] text-mut">
            Start a conversation with the other party about this order.
          </p>
        ) : (
          convData.messages.map((msg) => {
            const isMe = msg.senderId === currentUserId;
            if (msg.redacted) {
              return (
                <div key={msg.id} className={`flex ${isMe ? "justify-end" : "justify-start"}`}>
                  <span className="max-w-[75%] rounded-lg bg-surface-2 px-3 py-2 text-[13px] italic text-mut">
                    Message removed
                  </span>
                </div>
              );
            }
            return (
              <div key={msg.id} className={`flex flex-col ${isMe ? "items-end" : "items-start"}`}>
                {!isMe && (
                  <span className="mb-0.5 ml-1 text-[11px] font-semibold text-mut">
                    {msg.senderName}
                  </span>
                )}
                <div
                  className={`max-w-[75%] px-3 py-2 text-[13.5px] ${
                    isMe
                      ? "rounded-tl-lg rounded-b-lg bg-leaf-900 text-cream"
                      : "rounded-tr-lg rounded-b-lg border border-line bg-surface-2 text-ink"
                  }`}
                >
                  {msg.body}
                </div>
                <span className="mt-0.5 text-[10.5px] text-mut" suppressHydrationWarning>
                  {new Date(msg.createdAt).toLocaleTimeString("en-GB", {
                    hour: "2-digit",
                    minute: "2-digit",
                    timeZone: "Europe/London",
                  })}
                </span>
              </div>
            );
          })
        )}
      </div>

      {/* Input */}
      <div className="border-t border-line px-4 py-3">
        {enableAiReplies && (convData?.messages.length ?? 0) > 0 && (
          <div className="mb-2.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleSuggestReplies}
                disabled={aiLoading}
                className="inline-flex items-center gap-1.5 rounded-full border border-line-2 bg-surface-2 px-3 py-1 text-[11.5px] font-semibold text-leaf-800 hover:bg-leaf-50 disabled:opacity-50"
              >
                <Sparkles className="size-3 text-gold-600" aria-hidden="true" />
                {aiLoading ? "Thinking…" : aiSuggestions.length > 0 ? "Refresh suggestions" : "Suggest replies"}
              </button>
              {aiError && <span className="text-[11.5px] text-blush-d">{aiError}</span>}
            </div>
            {aiSuggestions.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {aiSuggestions.map((s, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setInputValue(s.body)}
                    className="rounded-full border border-line-2 bg-surface-2 px-3 py-1 text-left text-[11.5px] font-medium text-ink-2 hover:border-gold-400 hover:bg-surface hover:text-ink"
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        <form onSubmit={handleSubmit} className="flex gap-2">
          <textarea
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void sendMessage();
              }
            }}
            maxLength={2000}
            rows={1}
            placeholder="Type a message…"
            disabled={sending}
            className="min-h-[36px] flex-1 resize-none rounded-full border border-line-2 bg-surface-2 px-4 py-2 text-[13.5px] text-ink placeholder:text-mut focus:border-gold-500 focus:bg-surface focus:outline-none disabled:opacity-50"
            style={{ maxHeight: "80px" }}
          />
          <button
            type="submit"
            disabled={sending || !inputValue.trim()}
            aria-label="Send message"
            className="flex size-9 shrink-0 items-center justify-center rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 text-gold-ink shadow-gold active:scale-[0.97] disabled:opacity-50"
          >
            <Send className="size-4" aria-hidden="true" />
          </button>
        </form>
        {sendError && <p className="mt-1.5 text-[12px] text-blush-d">{sendError}</p>}
      </div>
    </div>
  );
}
