"use client";

import * as React from "react";
import { LocateFixed, MapPin } from "lucide-react";
import {
  CONSENT_CHANGE_EVENT,
  openCookiePreferences,
  parseConsent,
  readStoredConsentRaw,
  subscribeConsent,
} from "@/lib/consent";

export interface SearchResultsMapPin {
  id: string;
  name: string;
  lat: number;
  lng: number;
  priceMinor: number;
  ratingAvg: number | null;
  vendorSlug: string;
}

export interface SearchResultsMapProps {
  providers: SearchResultsMapPin[];
  selectedId?: string;
  onSelect?: (id: string) => void;
}

export function SearchResultsMap({ providers, selectedId, onSelect }: SearchResultsMapProps) {
  const rawConsent = React.useSyncExternalStore(
    subscribeConsent,
    readStoredConsentRaw,
    () => "ssr-hidden",
  );
  const mapsConsented = parseConsent(rawConsent)?.maps === true;
  const [loadedForView, setLoadedForView] = React.useState(false);
  const canLoadMap = mapsConsented || loadedForView;

  React.useEffect(() => {
    const handleConsentChange = () => {
      if (parseConsent(readStoredConsentRaw())?.maps === false) {
        setLoadedForView(false);
      }
    };
    window.addEventListener(CONSENT_CHANGE_EVENT, handleConsentChange);
    return () => window.removeEventListener(CONSENT_CHANGE_EVENT, handleConsentChange);
  }, []);

  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const mapRef = React.useRef<{
    fitAll: () => void;
    remove: () => void;
  } | null>(null);

  // We track selected ID changes via a ref — updated in useEffect only
  const selectedIdRef = React.useRef<string | undefined>(selectedId);

  React.useEffect(() => {
    selectedIdRef.current = selectedId;
  }, [selectedId]);

  // Build default center from first provider or Manchester
  const defaultCenter: [number, number] =
    providers[0] != null ? [providers[0].lat, providers[0].lng] : [53.4808, -2.2426];

  React.useEffect(() => {
    if (!canLoadMap) return;
    const el = containerRef.current;
    if (!el) return;

    let destroyed = false;

    void Promise.all([import("leaflet"), import("leaflet/dist/leaflet.css")]).then(([L]) => {
      if (destroyed || !containerRef.current) return;

      const map = L.map(containerRef.current, {
        center: defaultCenter,
        zoom: 12,
        dragging: true,
        scrollWheelZoom: true,
        touchZoom: true,
        doubleClickZoom: true,
        boxZoom: true,
        zoomControl: true,
      });

      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap contributors",
        maxZoom: 19,
      }).addTo(map);

      // Fit bounds to all pins
      if (providers.length > 0) {
        const latLngs = providers.map((p) => [p.lat, p.lng] as [number, number]);
        map.fitBounds(L.latLngBounds(latLngs), { padding: [32, 32] });
      }

      // Add pins
      for (const provider of providers) {
        const isSelected = provider.id === selectedIdRef.current;
        const pinHtml = makePinHtml(isSelected);

        const pinIcon = L.divIcon({
          className: "servyn-map-pin",
          html: pinHtml,
          iconSize: isSelected ? [34, 34] : [26, 26],
          iconAnchor: isSelected ? [17, 17] : [13, 13],
          popupAnchor: [0, isSelected ? -18 : -14],
        });

        const marker = L.marker([provider.lat, provider.lng], { icon: pinIcon }).addTo(map);

        const priceStr = `From £${(provider.priceMinor / 100).toFixed(2)} (incl. fee)`;
        const stars = provider.ratingAvg != null ? `★ ${provider.ratingAvg.toFixed(1)}` : "";

        const popupHtml = `
          <div style="min-width:160px;font-family:var(--font-sans,sans-serif)">
            <p style="margin:0 0 2px;font-weight:600;font-size:13px;color:var(--sv-ink)">${escapeHtml(provider.name)}</p>
            <p style="margin:0 0 6px;font-size:12px;color:var(--sv-mut)">${escapeHtml(priceStr)}${stars ? ` · ${stars}` : ""}</p>
            <a href="/services/${encodeURIComponent(provider.vendorSlug)}"
               style="display:inline-block;padding:4px 10px;background:var(--sv-leaf-900);color:var(--sv-cream);border-radius:9999px;font-size:11.5px;font-weight:600;text-decoration:none">
              View profile
            </a>
          </div>
        `;

        marker.bindPopup(popupHtml, { closeButton: false, maxWidth: 240 });

        marker.on("click", () => {
          onSelect?.(provider.id);
          marker.openPopup();
        });
      }

      mapRef.current = {
        fitAll: () => {
          if (providers.length > 0) {
            const latLngs = providers.map((p) => [p.lat, p.lng] as [number, number]);
            map.fitBounds(L.latLngBounds(latLngs), { padding: [32, 32] });
          }
        },
        remove: () => map.remove(),
      };
    });

    return () => {
      destroyed = true;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
    // Re-init when providers list changes (new search results)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reason: re-initialize map only when consent or provider list changes
  }, [canLoadMap, providers]);

  if (!canLoadMap) {
    return (
      <div className="rounded-md border border-line bg-surface-2 p-6 text-sm text-ink-2">
        <div className="flex items-start gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-leaf-900 text-gold-300">
            <MapPin className="size-5" aria-hidden="true" />
          </div>
          <div>
            <p className="font-serif text-base font-semibold text-ink">
              {providers.length > 0
                ? `${providers.length} provider${providers.length !== 1 ? "s" : ""} on the map`
                : "Map view"}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-mut">
              Interactive map tiles are loaded from OpenStreetMap only with your consent, as loading
              tiles shares your IP address with the map provider.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setLoadedForView(true)}
                className="cursor-pointer rounded-full bg-leaf-800 px-4 py-2 text-xs font-semibold text-cream transition-colors hover:bg-leaf-700"
              >
                Load interactive map
              </button>
              <button
                type="button"
                onClick={() => openCookiePreferences()}
                className="cursor-pointer rounded-full border border-line-2 bg-surface px-4 py-2 text-xs font-semibold text-ink transition-colors hover:border-leaf-700"
              >
                Cookie preferences
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="servyn-leaflet-map relative z-0 overflow-hidden rounded-md border border-line bg-cream-2">
      <div
        ref={containerRef}
        aria-label="Interactive map showing search results"
        className="h-[480px] w-full lg:h-[600px]"
      />
      <button
        type="button"
        onClick={() => mapRef.current?.fitAll()}
        className="absolute top-3 right-3 z-[400] inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-line bg-surface/95 px-3 py-1.5 text-xs font-semibold text-ink shadow-soft transition-colors hover:border-leaf-700 hover:text-leaf-800"
      >
        <LocateFixed className="size-3.5 text-leaf-700" aria-hidden="true" />
        <span>Fit all</span>
      </button>
    </div>
  );
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function makePinHtml(isSelected: boolean): string {
  const size = isSelected ? 34 : 26;
  const bg = isSelected ? "var(--sv-gold-400)" : "var(--sv-leaf-900)";
  const border = isSelected ? "var(--sv-leaf-900)" : "var(--sv-gold-300)";
  const innerBg = isSelected ? "var(--sv-leaf-900)" : "var(--sv-cream)";
  const innerSize = isSelected ? 10 : 8;
  return `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:${bg};border:3px solid ${border};box-shadow:var(--sv-shadow-lift);display:flex;align-items:center;justify-content:center;"><div style="width:${innerSize}px;height:${innerSize}px;border-radius:9999px;background:${innerBg};"></div></div>`;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
