import Link from "next/link";
import {
  Baby,
  Cake,
  Armchair,
  HeartHandshake,
  Home,
  Music,
  Palette,
  PartyPopper,
  ScissorsLineDashed,
  Shirt,
  ShoppingBasket,
  Sparkles,
  Store,
  Utensils,
  Wrench,
  ChefHat,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { CategoryNodeDto } from "@servyn/shared";
import type { CategoryIconKey } from "@servyn/shared";

// ─── Typed icon map ───────────────────────────────────────────────────────────
// Maps the category `icon` key (as stored in the DB) to a Lucide component.
// Never use dynamic string imports — the icon key is validated against this map.

export const CATEGORY_ICONS: Record<CategoryIconKey, LucideIcon> = {
  scissors: ScissorsLineDashed,
  sparkles: Sparkles,
  "party-popper": PartyPopper,
  palette: Palette,
  armchair: Armchair,
  music: Music,
  utensils: Utensils,
  cake: Cake,
  baby: Baby,
  shirt: Shirt,
  wrench: Wrench,
  "heart-handshake": HeartHandshake,
  store: Store,
  "shopping-basket": ShoppingBasket,
  home: Home,
  "chef-hat": ChefHat,
};

// ─── Tint class map ───────────────────────────────────────────────────────────
// Soft-background tint classes used on category tile accent circles.
const TINT_BG: Record<string, string> = {
  peach: "bg-peach",
  blush: "bg-blush",
  mint: "bg-mint",
  sky: "bg-sky",
  lav: "bg-lav",
  butter: "bg-butter",
  rose: "bg-rose",
  sage: "bg-sage",
};

const TINT_TEXT: Record<string, string> = {
  peach: "text-peach-d",
  blush: "text-blush-d",
  mint: "text-mint-d",
  sky: "text-sky-d",
  lav: "text-lav-d",
  butter: "text-butter-d",
  rose: "text-rose-d",
  sage: "text-sage-d",
};

// ─── Single tile ──────────────────────────────────────────────────────────────

function CategoryTile({
  node,
  href,
  showChildren = false,
}: {
  node: CategoryNodeDto;
  href: string;
  showChildren?: boolean;
}) {
  const Icon = node.icon ? CATEGORY_ICONS[node.icon] : null;
  const tintBg = node.tint ? (TINT_BG[node.tint] ?? "bg-mint") : "bg-mint";
  const tintText = node.tint ? (TINT_TEXT[node.tint] ?? "text-mint-d") : "text-mint-d";

  return (
    <article className="group relative block overflow-hidden rounded-lg border border-line bg-surface p-5 shadow-soft transition-[box-shadow,border-color] duration-200 hover:border-line-2 hover:shadow-lift">
      {/* Background tint accent */}
      <span
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute -top-5 -right-5 size-20 rounded-full opacity-70 transition-transform duration-300 group-hover:scale-110",
          tintBg,
        )}
      />

      <Link href={href} className="flex flex-col gap-3">
        {Icon && (
          <div
            className={cn(
              "flex size-11 items-center justify-center rounded-[12px] transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:scale-105",
              tintBg,
              tintText,
            )}
          >
            <Icon className="size-5" strokeWidth={1.75} aria-hidden="true" />
          </div>
        )}

        <div>
          <h3 className="font-serif text-[15px] font-semibold text-ink transition-colors group-hover:text-leaf-700">
            {node.name}
          </h3>
          {node.description && (
            <p className="mt-1 line-clamp-2 text-[12.5px] leading-[1.55] text-mut">
              {node.description}
            </p>
          )}
        </div>
      </Link>

      {/* Subcategory chips */}
      {showChildren && node.children.filter((c) => c.active).length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {node.children
            .filter((c) => c.active)
            .map((child) => (
              <Link
                key={child.slug}
                href={
                  child.kind === "product"
                    ? `/market?category=${child.slug}`
                    : `/services?category=${child.slug}`
                }
                className={cn(
                  "rounded-full px-2.5 py-0.5 text-[11.5px] font-medium transition-colors",
                  tintBg,
                  tintText,
                  "hover:opacity-80",
                )}
              >
                {child.name}
              </Link>
            ))}
        </div>
      )}
    </article>
  );
}

// ─── Grid ─────────────────────────────────────────────────────────────────────

/**
 * Renders a responsive grid of category tiles. Each tile links to the
 * relevant directory page (`/services?category=<slug>` for services,
 * `/market?category=<slug>` for products). Set `showChildren` to render
 * subcategory chips below the description.
 */
export function CategoryTileGrid({
  categories,
  showChildren = false,
  kind,
  className,
}: {
  categories: ReadonlyArray<CategoryNodeDto>;
  kind: "service" | "product";
  showChildren?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4",
        className,
      )}
    >
      {categories.map((node) => {
        const href =
          kind === "product" ? `/market?category=${node.slug}` : `/services?category=${node.slug}`;
        return <CategoryTile key={node.slug} node={node} href={href} showChildren={showChildren} />;
      })}
    </div>
  );
}
