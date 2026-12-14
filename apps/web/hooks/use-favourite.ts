"use client";

import * as React from "react";

/**
 * Optimistic toggle for saving / unsaving a vendor.
 *
 * Usage:
 *   const { saved, loading, toggle } = useFavourite(vendorId, initialSaved);
 *
 * - `saved` is updated immediately (optimistic).
 * - On network failure **or** non-2xx response the state reverts.
 * - `loading` is true while the fetch is in-flight (prevents double-clicks).
 * - When `vendorId` is empty (mock / demo provider with no DB row) the hook
 *   is a no-op — `toggle()` returns without firing any request.
 */
export function useFavourite(vendorId: string, initialSaved: boolean) {
  const [saved, setSaved] = React.useState(initialSaved);
  const [loading, setLoading] = React.useState(false);

  async function toggle() {
    // Guard: no-op for mock/demo providers that have no DB vendor profile ID.
    if (!vendorId || loading) return;

    const next = !saved;
    setSaved(next); // optimistic update
    setLoading(true);
    try {
      let res: Response;
      if (next) {
        res = await fetch("/api/v1/favourites", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ vendorId }),
        });
      } else {
        res = await fetch(`/api/v1/favourites/${encodeURIComponent(vendorId)}`, {
          method: "DELETE",
        });
      }
      // Revert on non-2xx (e.g. 400, 401, 500) so optimistic state never sticks
      // on a failed request.
      if (!res.ok) {
        setSaved(!next);
      }
    } catch {
      // Network failure — revert optimistic update
      setSaved(!next);
    } finally {
      setLoading(false);
    }
  }

  return { saved, loading, toggle } as const;
}
