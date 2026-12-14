"use client";
import * as React from "react";
import { Bell, Mail, MessageSquare, Smartphone } from "lucide-react";
import { toast } from "@/lib/toast";
import type { NotificationPreferences, NotificationEventType } from "@servyn/shared";

interface Props {
  initialPreferences: NotificationPreferences;
}

type ChannelKey = "email" | "sms" | "push";

const CHANNEL_META: Record<ChannelKey, { label: string; description: string; icon: React.ElementType }> = {
  email: {
    label: "Email",
    description: "Booking confirmations, payout notices, and account updates.",
    icon: Mail,
  },
  sms: {
    label: "Text messages (SMS)",
    description: "Reminders and urgent alerts. Opt-in only.",
    icon: MessageSquare,
  },
  push: {
    label: "Push notifications",
    description: "Real-time alerts in your browser. Opt-in only.",
    icon: Smartphone,
  },
};

const EVENT_GROUPS: Array<{ label: string; events: NotificationEventType[] }> = [
  {
    label: "Bookings",
    events: [
      "booking_requested",
      "booking_accepted",
      "booking_confirmed",
      "booking_declined",
      "booking_reminder",
      "booking_cancelled",
      "booking_completed",
    ],
  },
  {
    label: "Payments & Payouts",
    events: ["payout_released", "payout_paused", "auto_release_warning"],
  },
  {
    label: "Disputes",
    events: ["dispute_opened", "dispute_updated", "dispute_resolved"],
  },
  {
    label: "Reviews & Messages",
    events: ["review_invited", "new_message", "quote_received", "quote_accepted"],
  },
  {
    label: "Account",
    events: [
      "policy_updated",
      "security_alert",
      "data_export_ready",
      "account_deletion_confirmed",
    ],
  },
];

function humanizeEventType(type: NotificationEventType): string {
  return type
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function NotificationPreferencesClient({ initialPreferences }: Props) {
  const [prefs, setPrefs] = React.useState<NotificationPreferences>(initialPreferences);
  const [saving, setSaving] = React.useState(false);

  async function save(next: NotificationPreferences) {
    setSaving(true);
    try {
      const res = await fetch("/api/v1/account/notification-preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify(next),
      });
      if (res.ok) {
        toast.success("Preferences saved");
      } else {
        toast.error("Failed to save preferences");
      }
    } catch {
      toast.error("Failed to save preferences");
    } finally {
      setSaving(false);
    }
  }

  function toggleChannel(channel: ChannelKey) {
    const next = { ...prefs, [channel]: !prefs[channel] };
    setPrefs(next);
    void save(next);
  }

  function toggleEventOverride(event: NotificationEventType, channel: ChannelKey) {
    const existing = prefs.overrides?.[event] ?? {};
    const current = existing[channel] !== undefined ? existing[channel] : prefs[channel];
    const next: NotificationPreferences = {
      ...prefs,
      overrides: {
        ...prefs.overrides,
        [event]: { ...existing, [channel]: !current },
      },
    };
    setPrefs(next);
    void save(next);
  }

  return (
    <div className="mx-auto max-w-[720px] space-y-8">
      {/* Page header */}
      <div>
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-gold-600">
          Account settings
        </p>
        <h1 className="mt-1.5 flex items-center gap-3 font-serif text-[clamp(1.5rem,2.5vw,2rem)] font-semibold leading-[1.15] tracking-[-0.02em] text-ink">
          Notification preferences
        </h1>
        <p className="mt-1 text-[13.5px] text-mut">
          Choose how you hear about bookings, payouts, and account activity.
        </p>
      </div>

      {/* Channel toggles */}
      <section className="rounded-[18px] border border-line bg-surface p-6 shadow-soft">
        <h2 className="mb-4 font-serif text-[16px] font-semibold text-ink">Channels</h2>
        <div className="space-y-4">
          {(Object.entries(CHANNEL_META) as Array<[ChannelKey, (typeof CHANNEL_META)[ChannelKey]]>).map(
            ([channel, meta]) => {
              const Icon = meta.icon;
              const enabled = prefs[channel];
              return (
                <div key={channel} className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-leaf-50">
                      <Icon className="size-4 text-leaf-600" strokeWidth={1.75} aria-hidden="true" />
                    </div>
                    <div>
                      <p className="text-[14px] font-semibold text-ink">{meta.label}</p>
                      <p className="text-[12.5px] text-mut">{meta.description}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={enabled}
                    disabled={saving}
                    onClick={() => toggleChannel(channel)}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-leaf-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 ${enabled ? "bg-leaf-600" : "bg-line-2"}`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-surface shadow-soft ring-0 transition duration-200 ${enabled ? "translate-x-5" : "translate-x-0"}`}
                    />
                    <span className="sr-only">
                      {enabled ? "Disable" : "Enable"} {meta.label}
                    </span>
                  </button>
                </div>
              );
            },
          )}
        </div>
      </section>

      {/* Per-event overrides */}
      <section className="rounded-[18px] border border-line bg-surface p-6 shadow-soft">
        <div className="mb-4 flex items-center gap-2">
          <Bell className="size-4 text-leaf-600" strokeWidth={1.75} aria-hidden="true" />
          <h2 className="font-serif text-[16px] font-semibold text-ink">
            Event-level settings
          </h2>
        </div>
        <p className="mb-5 text-[13px] text-mut">
          Override individual event types. These take precedence over the channel toggles above.
        </p>
        <div className="space-y-6">
          {EVENT_GROUPS.map((group) => (
            <div key={group.label}>
              <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.1em] text-mut">
                {group.label}
              </p>
              <div className="divide-y divide-line rounded-[12px] border border-line overflow-hidden">
                {group.events.map((event) => {
                  const override = prefs.overrides?.[event] ?? {};
                  return (
                    <div key={event} className="flex items-center justify-between gap-4 bg-surface px-4 py-3">
                      <p className="text-[13.5px] text-ink">{humanizeEventType(event)}</p>
                      <div className="flex items-center gap-3">
                        {(["email", "sms", "push"] as ChannelKey[]).map((channel) => {
                          const channelEnabled = prefs[channel];
                          const overrideVal = override[channel];
                          const effective =
                            overrideVal !== undefined ? overrideVal : channelEnabled;
                          const hasOverride = overrideVal !== undefined;
                          return (
                            <button
                              key={channel}
                              type="button"
                              onClick={() => toggleEventOverride(event, channel)}
                              disabled={saving}
                              title={`${CHANNEL_META[channel].label}: ${effective ? "on" : "off"}${hasOverride ? " (overridden)" : ""}`}
                              className={`rounded-full px-2 py-0.5 text-[11px] font-semibold transition-colors disabled:opacity-60 ${
                                effective
                                  ? "bg-leaf-100 text-leaf-700"
                                  : "bg-surface-2 text-mut"
                              } ${hasOverride ? "ring-1 ring-leaf-400" : ""}`}
                            >
                              {channel.toUpperCase()}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
