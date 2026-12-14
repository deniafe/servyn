"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle } from "lucide-react";

interface Props {
  targetEmail: string;
  expiresAt: number;
}

export function ImpersonationBanner({ targetEmail, expiresAt }: Props) {
  const router = useRouter();
  const [stopping, setStopping] = React.useState(false);
  const [minutesLeft, setMinutesLeft] = React.useState<number>(() =>
    Math.max(1, Math.ceil((expiresAt - Date.now()) / 60000)),
  );

  React.useEffect(() => {
    const id = window.setInterval(() => {
      setMinutesLeft(Math.max(0, Math.ceil((expiresAt - Date.now()) / 60000)));
    }, 30000);
    return () => window.clearInterval(id);
  }, [expiresAt]);

  async function handleStop() {
    setStopping(true);
    try {
      await fetch("/api/v1/impersonation/stop", { method: "POST" });
      router.push("/admin/users");
      router.refresh();
    } finally {
      setStopping(false);
    }
  }

  return (
    <div
      role="status"
      className="border-b border-gold-300 bg-gold-100 px-4 py-2 text-[13px] text-butter-d"
    >
      <div className="mx-auto flex max-w-[1240px] flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-medium">
          <AlertTriangle className="size-4 shrink-0" aria-hidden />
          <span>
            You are impersonating <strong>{targetEmail}</strong> — session ends in{" "}
            {minutesLeft} min
          </span>
        </div>
        <button
          type="button"
          onClick={handleStop}
          disabled={stopping}
          className="rounded-full bg-leaf-900 px-3.5 py-1 text-[12px] font-semibold text-cream hover:bg-leaf-800 disabled:opacity-50"
        >
          {stopping ? "Ending…" : "End impersonation"}
        </button>
      </div>
    </div>
  );
}
