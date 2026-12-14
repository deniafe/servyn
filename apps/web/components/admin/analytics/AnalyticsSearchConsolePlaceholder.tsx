import { ExternalLink, Search } from "lucide-react";

export function AnalyticsSearchConsolePlaceholder() {
  return (
    <div className="rounded-lg border border-line bg-surface p-8 shadow-soft">
      <div className="mx-auto max-w-sm text-center">
        <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full bg-sky">
          <Search className="size-5 text-sky-d" />
        </div>
        <p className="font-serif text-[1.1rem] font-semibold text-ink">
          Search Console not connected
        </p>
        <p className="mt-2 text-[13.5px] leading-relaxed text-mut">
          Connect Google Search Console to see impressions, clicks, indexed pages, and your
          top-performing queries.
        </p>
        <div className="mt-5 rounded-md border border-line-2 bg-surface-2 p-4 text-left">
          <p className="text-[12px] font-semibold uppercase tracking-[0.1em] text-mut">
            Setup steps
          </p>
          <ol className="mt-3 flex flex-col gap-2">
            {[
              "Create a Google Cloud service account with Search Console read access.",
              'Add the service account email as a "restricted user" in Search Console.',
              "Export the service account JSON key and base64-encode it.",
              "Set GOOGLE_SEARCH_CONSOLE_KEY and GOOGLE_SEARCH_CONSOLE_SITE_URL env vars.",
              "Redeploy — this page will populate automatically.",
            ].map((step, i) => (
              <li key={i} className="flex gap-2 text-[12.5px] text-mut">
                <span className="mt-px flex size-4 shrink-0 items-center justify-center rounded-full bg-leaf-100 text-[10px] font-bold text-leaf-700">
                  {i + 1}
                </span>
                {step}
              </li>
            ))}
          </ol>
        </div>
        <a
          href="https://developers.google.com/webmaster-tools/v1/searchanalytics"
          target="_blank"
          rel="noopener noreferrer"
          className="mt-4 inline-flex items-center gap-1.5 text-[12.5px] font-medium text-leaf-600 hover:text-leaf-800"
        >
          Search Console API docs
          <ExternalLink className="size-3.5" />
        </a>
      </div>
    </div>
  );
}
