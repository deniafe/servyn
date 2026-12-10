"use client";

/**
 * Thin dynamic-import wrapper around SearchResultsMap.
 * Used by both ServicesDirectory (map/list toggle) and the /search page.
 * The actual Leaflet implementation is loaded only on the client (ssr: false).
 */
import dynamic from "next/dynamic";
import type { SearchResultsMapProps } from "./SearchResultsMap";

const SearchResultsMapDynamic = dynamic(
  () => import("./SearchResultsMap").then((m) => ({ default: m.SearchResultsMap })),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[480px] w-full items-center justify-center rounded-md border border-line bg-surface-2 lg:h-[600px]">
        <span className="text-sm text-mut">Loading map…</span>
      </div>
    ),
  },
);

export function ServicesMapView(props: SearchResultsMapProps) {
  return <SearchResultsMapDynamic {...props} />;
}
