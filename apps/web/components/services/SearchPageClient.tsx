"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { BookmarkPlus, ChevronDown, Filter, LayoutGrid, Map, MapPin, Search, X } from "lucide-react";
import type { LocationDto, ServiceSearchResultDto, ServiceSearchParams } from "@servyn/shared";
import type { CategoryNodeDto } from "@servyn/shared";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ServicesMapView } from "@/components/services/ServicesMapView";
import { cn } from "@/lib/utils";

interface SearchPageClientProps {
  initialResults: ServiceSearchResultDto[];
  initialTotal: number;
  initialParams: ServiceSearchParams;
  categories: CategoryNodeDto[];
}

export function SearchPageClient({
  initialResults,
  initialTotal,
  initialParams,
  categories,
}: SearchPageClientProps) {
  const router = useRouter();
  const searchParamsHook = useSearchParams();

  const [results, setResults] = React.useState(initialResults);
  const [total, setTotal] = React.useState(initialTotal);
  const [currentPage, setCurrentPage] = React.useState(initialParams.page);
  const [loading, setLoading] = React.useState(false);
  const [loadMoreError, setLoadMoreError] = React.useState<string | null>(null);
  const [q, setQ] = React.useState(initialParams.q ?? "");
  const [location, setLocation] = React.useState(initialParams.location ?? "");
  const [locationSuggestions, setLocationSuggestions] = React.useState<LocationDto[]>([]);
  const [locationMenuOpen, setLocationMenuOpen] = React.useState(false);
  const [locationActiveIdx, setLocationActiveIdx] = React.useState(-1);
  const locationBoxRef = React.useRef<HTMLDivElement | null>(null);
  const [saveSearchOpen, setSaveSearchOpen] = React.useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = React.useState(false);

  React.useEffect(() => {
    if (!locationMenuOpen) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const qs = location.trim() ? `?q=${encodeURIComponent(location.trim())}` : "";
        const res = await fetch(`/api/v1/locations${qs}`, { signal: controller.signal });
        if (!res.ok) return;
        const json = (await res.json()) as { ok?: boolean; data?: { locations?: LocationDto[] } };
        const list = json.data?.locations ?? [];
        setLocationSuggestions(list.slice(0, 8));
        setLocationActiveIdx(-1);
      } catch {
        // Ignore aborted or transient autocomplete errors
      }
    }, 150);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [location, locationMenuOpen]);

  React.useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (locationBoxRef.current && !locationBoxRef.current.contains(e.target as Node)) {
        setLocationMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  // View mode: list or map
  const viewMode = (searchParamsHook.get("view") ?? "list") as "list" | "map";
  function setViewMode(mode: "list" | "map") {
    const next = new URLSearchParams(searchParamsHook.toString());
    next.set("view", mode);
    router.replace(`?${next.toString()}`, { scroll: false });
  }

  // Push a new search to the URL (triggers SSR re-render on the server)
  function submitSearch(e: React.FormEvent) {
    e.preventDefault();
    const params = new URLSearchParams();
    if (q.trim()) params.set("q", q.trim());
    if (location.trim()) params.set("location", location.trim());
    router.push(`/search?${params.toString()}`);
  }

  // Load more via client-side API call
  async function loadMore() {
    if (loading) return;
    setLoading(true);
    setLoadMoreError(null);
    try {
      const nextPage = currentPage + 1;
      const qs = new URLSearchParams(searchParamsHook.toString());
      qs.set("page", String(nextPage));
      const res = await fetch(`/api/v1/services/search?${qs.toString()}`);
      if (!res.ok) {
        setLoadMoreError(
          res.status === 429
            ? "Too many requests — please wait a moment and try again."
            : "Could not load more results. Please try again.",
        );
        return;
      }
      const data = (await res.json()) as {
        results: ServiceSearchResultDto[];
        total: number;
        page: number;
      };
      setResults((prev) => [...prev, ...data.results]);
      setTotal(data.total);
      setCurrentPage(nextPage);
    } catch {
      setLoadMoreError("Network error while loading more results. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  const hasMore = results.length < total;

  // Result count label
  const queryLabel = initialParams.q?.trim()
    ? `"${initialParams.q.trim()}"${initialParams.location ? ` near ${initialParams.location}` : ""}`
    : initialParams.location
      ? `near ${initialParams.location}`
      : "all services";

  // Service categories (top-level only) for filter sidebar
  const serviceCategories = categories.filter((c) => c.kind === "service");

  return (
    <>
      {/* Search masthead */}
      <section className="border-b border-line bg-surface">
        <div className="mx-auto w-full max-w-[1240px] px-6 py-6 lg:px-8">
          <form onSubmit={submitSearch} className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="flex min-w-0 flex-1 items-center gap-2 rounded-full border border-line-2 bg-surface-2 px-4 py-2.5">
              <Search className="size-4 shrink-0 text-mut" strokeWidth={1.85} aria-hidden="true" />
              <input
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search braids, jollof, barber…"
                aria-label="Search keyword"
                className="min-w-0 flex-1 bg-transparent text-[13.5px] text-ink placeholder:text-placeholder focus:outline-none"
              />
              {q && (
                <button
                  type="button"
                  onClick={() => setQ("")}
                  aria-label="Clear keyword"
                  className="flex size-5 cursor-pointer items-center justify-center rounded-full bg-cream-2 text-mut hover:text-ink"
                >
                  <X className="size-3" strokeWidth={2} />
                </button>
              )}
            </div>

            <div ref={locationBoxRef} className="relative w-full sm:w-56">
              <div className="flex min-w-0 w-full items-center gap-2 rounded-full border border-line-2 bg-surface-2 px-4 py-2.5">
                <span className="text-[12px] font-semibold text-mut">Near</span>
                <input
                  type="text"
                  role="combobox"
                  aria-expanded={locationMenuOpen && locationSuggestions.length > 0}
                  aria-autocomplete="list"
                  aria-controls="search-location-listbox"
                  value={location}
                  onFocus={() => setLocationMenuOpen(true)}
                  onChange={(e) => {
                    setLocation(e.target.value);
                    setLocationMenuOpen(true);
                  }}
                  onKeyDown={(e) => {
                    if (!locationMenuOpen || locationSuggestions.length === 0) return;
                    if (e.key === "ArrowDown") {
                      e.preventDefault();
                      setLocationActiveIdx((idx) => (idx + 1) % locationSuggestions.length);
                    } else if (e.key === "ArrowUp") {
                      e.preventDefault();
                      setLocationActiveIdx((idx) =>
                        idx <= 0 ? locationSuggestions.length - 1 : idx - 1,
                      );
                    } else if (e.key === "Enter" && locationActiveIdx >= 0) {
                      e.preventDefault();
                      const chosen = locationSuggestions[locationActiveIdx];
                      if (chosen) {
                        setLocation(chosen.name);
                        setLocationMenuOpen(false);
                      }
                    } else if (e.key === "Escape") {
                      setLocationMenuOpen(false);
                    }
                  }}
                  placeholder="Postcode or area"
                  aria-label="Location or postcode"
                  className="min-w-0 flex-1 bg-transparent text-[13.5px] text-ink placeholder:text-placeholder focus:outline-none"
                />
              </div>
              {locationMenuOpen && locationSuggestions.length > 0 && (
                <ul
                  id="search-location-listbox"
                  role="listbox"
                  className="absolute left-0 right-0 top-full z-[150] mt-1.5 max-h-60 overflow-y-auto rounded-md border border-line bg-surface py-1 shadow-soft"
                >
                  {locationSuggestions.map((loc, idx) => (
                    <li key={loc.slug} role="option" aria-selected={idx === locationActiveIdx}>
                      <button
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          setLocation(loc.name);
                          setLocationMenuOpen(false);
                        }}
                        className={cn(
                          "flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-[13px] transition-colors",
                          idx === locationActiveIdx
                            ? "bg-surface-2 text-ink"
                            : "text-ink-2 hover:bg-surface-2 hover:text-ink",
                        )}
                      >
                        <span className="flex items-center gap-2 truncate">
                          <MapPin className="size-3.5 shrink-0 text-leaf-600" aria-hidden="true" />
                          <span className="truncate font-medium">{loc.name}</span>
                        </span>
                        <span className="shrink-0 text-[11px] capitalize text-mut">
                          {loc.kind}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <button
              type="submit"
              className="shrink-0 cursor-pointer rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-5 py-2.5 text-[13.5px] font-bold text-gold-ink shadow-gold active:scale-[0.97]"
            >
              Search
            </button>
          </form>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <p className="text-[13px] text-mut">
              {total > 0 ? (
                <>
                  <span className="font-serif font-bold text-ink">{total}</span>{" "}
                  {total === 1 ? "result" : "results"} for {queryLabel}
                </>
              ) : (
                <>No results for {queryLabel}</>
              )}
            </p>

            <div className="flex flex-wrap items-center gap-2">
              {/* Date popover stub — available in U11 */}
              <Popover>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-line-2 bg-surface px-3 py-1.5 text-[12.5px] font-semibold text-ink-2 transition-colors hover:border-leaf-700"
                  >
                    <span>Date</span>
                    <span className="rounded-full bg-butter px-1.5 py-0.5 text-[10px] font-bold text-butter-d">
                      Soon
                    </span>
                  </button>
                </PopoverTrigger>
                <PopoverContent className="w-72 rounded-md border border-line bg-surface p-4 shadow-soft">
                  <p className="text-[13px] leading-relaxed text-ink-2">
                    Availability filtering is coming soon — browse all slots for now.
                  </p>
                  <Link
                    href="/services"
                    className="mt-2.5 inline-block text-[12.5px] font-semibold text-leaf-700 underline underline-offset-2 hover:text-leaf-900"
                  >
                    Browse all services
                  </Link>
                </PopoverContent>
              </Popover>

              <Link
                href="/services"
                className="hidden text-[12.5px] font-semibold text-leaf-700 transition-colors hover:text-leaf-900 sm:inline-block"
              >
                Browse all services
              </Link>

              <button
                type="button"
                onClick={() => setSaveSearchOpen(true)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-line-2 bg-surface px-3 py-1.5 text-[12.5px] font-semibold text-ink-2 transition-colors hover:border-leaf-700 hover:text-ink"
              >
                <BookmarkPlus className="size-3.5 text-leaf-600" aria-hidden="true" />
                <span>Save search</span>
              </button>

              {/* Map/list toggle */}
              <div
                role="group"
                aria-label="View mode"
                className="flex overflow-hidden rounded-lg border border-line"
              >
                <button
                  type="button"
                  aria-pressed={viewMode === "list"}
                  onClick={() => setViewMode("list")}
                  className={cn(
                    "flex cursor-pointer items-center gap-1.5 px-3 py-1.5 text-[12.5px] font-semibold transition-colors",
                    viewMode === "list"
                      ? "bg-leaf-900 text-cream"
                      : "bg-surface text-ink-2 hover:bg-surface-2",
                  )}
                >
                  <LayoutGrid className="size-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">List</span>
                </button>
                <button
                  type="button"
                  aria-pressed={viewMode === "map"}
                  onClick={() => setViewMode("map")}
                  className={cn(
                    "flex cursor-pointer items-center gap-1.5 border-l border-line px-3 py-1.5 text-[12.5px] font-semibold transition-colors",
                    viewMode === "map"
                      ? "bg-leaf-900 text-cream"
                      : "bg-surface text-ink-2 hover:bg-surface-2",
                  )}
                >
                  <Map className="size-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Map</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => setMobileFiltersOpen(true)}
                className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-line-2 bg-surface px-3 py-1.5 text-[12.5px] font-semibold text-ink shadow-soft lg:hidden"
              >
                <Filter className="size-3.5 text-leaf-700" aria-hidden="true" />
                <span>Filters</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Main content */}
      <div className="mx-auto w-full max-w-[1240px] px-6 py-8 lg:px-8">
        <div className="flex gap-8">
          {/* Desktop filter sidebar */}
          <aside className="hidden w-56 shrink-0 lg:block">
            <SearchFiltersPanel categories={serviceCategories} initialParams={initialParams} />
          </aside>

          {/* Results */}
          <div className="min-w-0 flex-1">
            {viewMode === "map" ? (
              <div className="space-y-4">
                {results.length === 0 && (
                  <p className="rounded-md border border-line bg-surface px-4 py-3 text-[13px] text-mut">
                    No matching providers found for these filters — showing Manchester map area.
                  </p>
                )}
                <ServicesMapView
                  providers={results
                    .filter((r) => r.lat != null && r.lng != null)
                    .map((r) => ({
                      id: r.serviceId,
                      name: r.vendorName,
                      lat: r.lat!,
                      lng: r.lng!,
                      priceMinor: r.priceMinor,
                      ratingAvg: r.ratingAvg,
                      vendorSlug: r.vendorSlug,
                    }))}
                />
              </div>
            ) : results.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-lg border border-line bg-surface px-6 py-16 text-center shadow-soft">
                <span className="mb-3 flex size-12 items-center justify-center rounded-full bg-surface-2 text-mut">
                  <Search className="size-5" aria-hidden="true" />
                </span>
                <p className="font-serif text-[20px] font-semibold text-ink">No results found</p>
                <p className="mt-1.5 max-w-[36ch] text-[13.5px] text-mut">
                  Try removing some filters, checking the spelling, or browse all available
                  providers.
                </p>
                <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                  <Link
                    href="/services"
                    className="cursor-pointer rounded-full bg-leaf-900 px-5 py-2.5 text-[13px] font-semibold text-cream transition-colors hover:bg-leaf-800"
                  >
                    Browse all services
                  </Link>
                  <Link
                    href="/search"
                    className="cursor-pointer rounded-full border border-line-2 bg-surface px-5 py-2.5 text-[13px] font-semibold text-ink transition-colors hover:bg-surface-2"
                  >
                    Clear search
                  </Link>
                </div>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                  {results.map((result) => (
                    <SearchResultCard key={result.serviceId} result={result} />
                  ))}
                </div>

                {loadMoreError && (
                  <p role="alert" className="mt-6 text-center text-[13px] font-medium text-danger">
                    {loadMoreError}
                  </p>
                )}

                {hasMore && (
                  <div className="mt-8 flex justify-center">
                    <button
                      type="button"
                      onClick={() => void loadMore()}
                      disabled={loading}
                      className="cursor-pointer rounded-full border border-line-2 bg-surface px-6 py-2.5 text-[13.5px] font-semibold text-ink shadow-soft transition-colors hover:border-leaf-700 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {loading ? "Loading…" : `Load more (${total - results.length} remaining)`}
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      {/* Mobile filter dialog (accessible Radix Dialog with focus trap & Escape handling) */}
      <Dialog open={mobileFiltersOpen} onOpenChange={setMobileFiltersOpen}>
        <DialogContent className="max-h-[82vh] max-w-md overflow-y-auto rounded-lg border border-line bg-surface p-6 shadow-modal lg:hidden">
          <DialogHeader>
            <DialogTitle className="font-serif text-[18px] font-semibold text-ink">
              Filters
            </DialogTitle>
          </DialogHeader>
          <div className="mt-3">
            <SearchFiltersPanel
              categories={serviceCategories}
              initialParams={initialParams}
              onApply={() => setMobileFiltersOpen(false)}
            />
          </div>
        </DialogContent>
      </Dialog>

      {/* Save-search dialog stub */}
      <Dialog open={saveSearchOpen} onOpenChange={setSaveSearchOpen}>
        <DialogContent className="max-w-sm rounded-lg border border-line bg-surface p-6 shadow-modal">
          <DialogHeader>
            <DialogTitle className="font-serif text-[20px] font-semibold text-ink">
              Save this search
            </DialogTitle>
            <DialogDescription className="mt-1.5 text-[13.5px] leading-relaxed text-ink-2">
              Get notified when new providers match your search. Alerts are coming soon —
              we&rsquo;ll let you know when this feature launches.
            </DialogDescription>
          </DialogHeader>
          <div className="mt-5 flex justify-end">
            <button
              type="button"
              onClick={() => setSaveSearchOpen(false)}
              className="cursor-pointer rounded-full bg-leaf-800 px-5 py-2.5 text-[13.5px] font-semibold text-cream transition-colors hover:bg-leaf-700"
            >
              Got it
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

// ── Filter sidebar ─────────────────────────────────────────────────────────────

function SearchFiltersPanel({
  categories,
  initialParams,
  onApply,
}: {
  categories: CategoryNodeDto[];
  initialParams: ServiceSearchParams;
  onApply?: () => void;
}) {
  const router = useRouter();
  const searchParamsHook = useSearchParams();

  function applyFilter(key: string, value: string | undefined) {
    const next = new URLSearchParams(searchParamsHook.toString());
    if (value) {
      next.set(key, value);
    } else {
      next.delete(key);
    }
    next.delete("page");
    router.replace(`/search?${next.toString()}`, { scroll: false });
    onApply?.();
  }

  return (
    <div className="flex flex-col gap-5">
      {/* Category */}
      <div>
        <p className="text-[10.5px] font-bold tracking-[0.1em] uppercase text-mut">Category</p>
        <ul className="mt-2 flex flex-col gap-1">
          <li>
            <button
              type="button"
              onClick={() => applyFilter("category", undefined)}
              className={cn(
                "w-full cursor-pointer rounded-sm px-2.5 py-1.5 text-left text-[12.5px] font-semibold transition-colors",
                !initialParams.category
                  ? "bg-leaf-900 text-cream"
                  : "text-ink-2 hover:bg-surface-2",
              )}
            >
              All categories
            </button>
          </li>
          {categories.map((cat) => (
            <li key={cat.slug}>
              <button
                type="button"
                onClick={() => applyFilter("category", cat.slug)}
                className={cn(
                  "w-full cursor-pointer rounded-sm px-2.5 py-1.5 text-left text-[12.5px] font-medium transition-colors",
                  initialParams.category === cat.slug
                    ? "bg-leaf-900 font-semibold text-cream"
                    : "text-ink-2 hover:bg-surface-2 hover:text-ink",
                )}
              >
                {cat.name}
              </button>
            </li>
          ))}
        </ul>
      </div>

      {/* Price */}
      <div>
        <label
          htmlFor="search-max-price"
          className="text-[10.5px] font-bold tracking-[0.1em] uppercase text-mut"
        >
          Max price
        </label>
        <div className="relative mt-1.5">
          <select
            id="search-max-price"
            value={initialParams.maxPrice ?? ""}
            onChange={(e) => applyFilter("maxPrice", e.target.value || undefined)}
            className="w-full cursor-pointer appearance-none rounded-sm border border-line-2 bg-surface-2 py-1.5 pr-8 pl-3 text-[12.5px] font-medium text-ink focus:border-leaf-700 focus:outline-none"
          >
            <option value="">Any price</option>
            <option value="3000">Up to £30</option>
            <option value="5000">Up to £50</option>
            <option value="10000">Up to £100</option>
            <option value="15000">Up to £150</option>
          </select>
          <ChevronDown
            className="pointer-events-none absolute top-1/2 right-2.5 size-3.5 -translate-y-1/2 text-mut"
            aria-hidden="true"
          />
        </div>
      </div>

      {/* Min rating */}
      <div>
        <p className="text-[10.5px] font-bold tracking-[0.1em] uppercase text-mut">Min rating</p>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {[
            { label: "Any", value: "" },
            { label: "4.0+", value: "4" },
            { label: "4.5+", value: "4.5" },
            { label: "4.8+", value: "4.8" },
          ].map((opt) => (
            <button
              key={opt.label}
              type="button"
              onClick={() => applyFilter("minRating", opt.value || undefined)}
              className={cn(
                "cursor-pointer rounded-full border px-3 py-1 text-[12px] font-semibold transition-colors",
                (initialParams.minRating ? String(initialParams.minRating) : "") === opt.value
                  ? "border-leaf-900 bg-leaf-900 text-cream"
                  : "border-line-2 bg-surface text-ink-2 hover:border-leaf-700",
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Verified only */}
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12.5px] font-medium text-ink">Verified only</span>
        <button
          type="button"
          role="switch"
          aria-checked={!!initialParams.verifiedOnly}
          onClick={() =>
            applyFilter("verifiedOnly", initialParams.verifiedOnly ? undefined : "true")
          }
          className={cn(
            "relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-colors",
            initialParams.verifiedOnly ? "bg-leaf-700" : "bg-line-2",
          )}
        >
          <span
            className={cn(
              "inline-block size-3.5 rounded-full bg-surface shadow-xs transition-transform",
              initialParams.verifiedOnly ? "translate-x-4" : "translate-x-0",
            )}
          />
        </button>
      </div>
    </div>
  );
}

// ── Individual search result card ─────────────────────────────────────────────

function SearchResultCard({ result }: { result: ServiceSearchResultDto }) {
  const pricePounds = (result.priceMinor / 100).toFixed(2);

  return (
    <Link
      href={`/services/${result.vendorSlug}`}
      className="group flex flex-col rounded-lg border border-line bg-surface p-5 shadow-soft transition-all hover:border-line-2 hover:shadow-lift"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold text-ink transition-colors group-hover:text-leaf-800">
            {result.vendorName}
          </p>
          {result.area && <p className="mt-0.5 text-[12px] text-mut">{result.area}</p>}
        </div>
        {result.verificationStatus === "verified" && (
          <span className="shrink-0 rounded-full bg-mint px-2 py-0.5 text-[10.5px] font-bold text-mint-d">
            Verified
          </span>
        )}
      </div>

      <p className="mt-2 text-[13.5px] font-semibold text-ink">{result.serviceTitle}</p>
      {result.serviceDescription && (
        <p className="mt-1 line-clamp-2 text-[12.5px] leading-relaxed text-ink-2">
          {result.serviceDescription}
        </p>
      )}

      <div className="mt-3 flex items-center justify-between">
        <span className="font-serif text-[16px] font-bold text-ink">
          from £{pricePounds}{" "}
          <span className="font-sans text-[11px] font-normal text-mut">(incl. fee)</span>
        </span>
        {result.ratingAvg != null && result.ratingAvg > 0 ? (
          <span className="text-[12px] text-mut">
            ★ {result.ratingAvg.toFixed(1)}
            {result.ratingCount > 0 ? ` (${result.ratingCount})` : ""}
          </span>
        ) : (
          <span className="rounded-full bg-butter px-2 py-0.5 text-[10.5px] font-bold text-butter-d">
            New
          </span>
        )}
      </div>

      <p className="mt-1.5 text-[11.5px] text-mut">
        {result.durationMinutes} mins · {result.categoryName}
      </p>
    </Link>
  );
}
