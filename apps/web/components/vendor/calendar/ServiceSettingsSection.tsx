"use client";

import * as React from "react";
import { updateServiceAction } from "@/app/(vendor)/vendor/actions";

export interface ServiceSettingsItem {
  id: string;
  title: string;
  leadTimeMinutes: number;
  bufferMinutes: number;
}

const LEAD_OPTIONS = [0, 15, 30, 60, 120, 240];
const BUFFER_OPTIONS = [0, 15, 30, 60];

const selectClass =
  "rounded-md border-[1.5px] border-line-2 bg-surface-2 px-3 py-2 text-[13.5px] text-ink focus:border-gold-500 focus:bg-surface focus:outline-none disabled:opacity-60";

function withCurrent(options: number[], current: number): number[] {
  return options.includes(current) ? options : [...options, current].sort((a, b) => a - b);
}

function label(m: number): string {
  return m === 0 ? "None" : `${m} min`;
}

function ServiceRow({ service }: { service: ServiceSettingsItem }) {
  const [lead, setLead] = React.useState(service.leadTimeMinutes);
  const [buffer, setBuffer] = React.useState(service.bufferMinutes);
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [saved, setSaved] = React.useState(false);

  async function save(next: { leadTimeMinutes?: number; bufferMinutes?: number }) {
    setPending(true);
    setError(null);
    setSaved(false);
    try {
      const result = await updateServiceAction(service.id, next);
      if (!result.ok) setError(result.error.message);
      else setSaved(true);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3 border-b border-line py-3 last:border-0">
      <span className="min-w-40 flex-1 text-[14px] font-semibold text-ink">{service.title}</span>
      <label htmlFor={`lead-${service.id}`} className="text-[13px] text-mut">
        Lead time
      </label>
      <select
        id={`lead-${service.id}`}
        value={lead}
        disabled={pending}
        onChange={(e) => {
          const v = Number(e.target.value);
          setLead(v);
          void save({ leadTimeMinutes: v });
        }}
        className={selectClass}
      >
        {withCurrent(LEAD_OPTIONS, service.leadTimeMinutes).map((m) => (
          <option key={m} value={m}>
            {label(m)}
          </option>
        ))}
      </select>
      <label htmlFor={`buffer-${service.id}`} className="text-[13px] text-mut">
        Buffer
      </label>
      <select
        id={`buffer-${service.id}`}
        value={buffer}
        disabled={pending}
        onChange={(e) => {
          const v = Number(e.target.value);
          setBuffer(v);
          void save({ bufferMinutes: v });
        }}
        className={selectClass}
      >
        {withCurrent(BUFFER_OPTIONS, service.bufferMinutes).map((m) => (
          <option key={m} value={m}>
            {label(m)}
          </option>
        ))}
      </select>
      {saved && !error && <span className="text-[12px] text-leaf-700">Saved</span>}
      {error && <span className="w-full text-[12.5px] text-blush-d">{error}</span>}
    </div>
  );
}

export function ServiceSettingsSection({ services }: { services: ServiceSettingsItem[] }) {
  if (services.length === 0) return null;
  return (
    <section>
      <h2 className="mb-3 text-[16px] font-semibold text-ink">Service settings</h2>
      <div className="rounded-lg border border-line bg-surface px-5 py-2 shadow-soft">
        {services.map((s) => (
          <ServiceRow key={s.id} service={s} />
        ))}
      </div>
    </section>
  );
}
