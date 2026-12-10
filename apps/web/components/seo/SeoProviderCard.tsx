import Link from "next/link";
import type { ServiceProvider } from "@/lib/data/services";

export function SeoProviderCard({
  provider,
  subtitle,
}: {
  provider: ServiceProvider;
  subtitle?: string;
}) {
  return (
    <Link
      href={`/services/${provider.id}`}
      className="group flex flex-col rounded-lg border border-line bg-surface p-5 shadow-soft transition-all hover:border-line-2 hover:shadow-lift"
    >
      <div className="flex items-start gap-3">
        <div
          className={`flex size-11 shrink-0 items-center justify-center rounded-full text-sm font-bold ${provider.avatarColorClass ?? "bg-leaf-100 text-leaf-800"}`}
        >
          {provider.initials}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold text-ink transition-colors group-hover:text-leaf-800">
            {provider.name}
          </p>
          <p className="mt-0.5 text-[12.5px] text-mut">{subtitle ?? provider.area}</p>
        </div>
      </div>
      <p className="mt-3 line-clamp-2 text-[13.5px] leading-[1.5] text-ink-2">{provider.tagline}</p>
      <div className="mt-3 flex items-center justify-between">
        <span className="text-[13px] font-semibold text-ink">From £{provider.startingPrice}</span>
        {provider.rating > 0 && (
          <span className="text-[12px] text-mut">
            ★ {provider.rating.toFixed(1)}
            {provider.reviews > 0 ? ` (${provider.reviews})` : ""}
          </span>
        )}
      </div>
    </Link>
  );
}
