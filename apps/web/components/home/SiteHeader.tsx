"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@clerk/nextjs";
import { ChevronDown, Menu, MessageSquare, ShoppingCart, X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { HeaderAuthSlot } from "@/components/auth/HeaderAuthSlot";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { BROWSE_MARKET_PLACES, BROWSE_SERVICES, BrowseMenu } from "@/components/home/BrowseMenu";
import { useCart } from "@/components/home/CartProvider";
import { ClientNotificationsBell } from "@/components/home/ClientNotificationsBell";
import { cn } from "@/lib/utils";

const NAV_ITEMS: ReadonlyArray<{
  label: string;
  href: string;
}> = [
  { label: "Services", href: "/services" },
  { label: "Market", href: "/market" },
];

export function SiteHeader() {
  const pathname = usePathname();
  const { isSignedIn } = useAuth();
  const shouldReduceMotion = useReducedMotion();
  const { cartCount, openCart } = useCart();
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [mobileBrowseOpen, setMobileBrowseOpen] = React.useState(false);
  const [isScrolled, setIsScrolled] = React.useState(false);

  React.useEffect(() => {
    const onScroll = () => {
      setIsScrolled(window.scrollY > 8);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <>
      <header
        className={cn(
          "fixed inset-x-0 top-0 z-[100] text-cream transition-[background-color,box-shadow,border-color] duration-300 ease-standard",
          isScrolled
            ? "apple-glass-header border-b border-cream/10 shadow-[0_8px_30px_rgba(7,30,22,0.45)]"
            : "bg-leaf-900",
        )}
      >
        <div
          aria-hidden="true"
          className="h-1.5 w-full"
          style={{ background: "var(--sv-kente)" }}
        />

        <div className="mx-auto flex h-[calc(var(--sv-hdr-h)-6px)] max-w-[1240px] items-center justify-between gap-4 px-6 max-[720px]:px-4 min-[921px]:grid min-[921px]:grid-cols-[1fr_auto_1fr]">
          <Link
            href="/"
            aria-label="Servyn home"
            className="flex shrink-0 items-center justify-self-start"
          >
            <BrandLogo priority className="h-8 max-[720px]:h-7" />
          </Link>

          <nav
            aria-label="Primary"
            className="hidden items-center gap-1 justify-self-center min-[921px]:flex"
          >
            <BrowseMenu />
            {NAV_ITEMS.map((item) => {
              const isActive = pathname.startsWith(item.href);

              return (
                <Link
                  key={item.label}
                  href={item.href}
                  aria-current={isActive ? "page" : undefined}
                  className={cn(
                    "relative inline-flex items-center rounded-full px-3 py-1.5 text-[14px] font-medium transition-colors",
                    isActive
                      ? "bg-cream/10 text-gold-300"
                      : "text-cream-75 hover:bg-cream/8 hover:text-cream",
                  )}
                >
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-1.5 justify-self-end sm:gap-2">
            <motion.button
              type="button"
              whileTap={{ scale: 0.94 }}
              onClick={openCart}
              aria-label={`Open basket (${cartCount} items)`}
              className="relative inline-flex size-9 cursor-pointer items-center justify-center rounded-full text-cream-75 transition-colors hover:bg-cream/10 hover:text-cream"
            >
              <ShoppingCart className="size-[18px]" aria-hidden="true" />
              {cartCount > 0 ? (
                <span className="absolute top-0.5 right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full border-2 border-leaf-900 bg-red px-1 text-[10px] font-extrabold text-cream tabular-nums">
                  {cartCount}
                </span>
              ) : null}
            </motion.button>

            <ClientNotificationsBell />

            {isSignedIn ? (
              <Link
                href="/messages"
                aria-label="Messages"
                aria-current={pathname.startsWith("/messages") ? "page" : undefined}
                className={cn(
                  "relative inline-flex size-9 cursor-pointer items-center justify-center rounded-full transition-colors",
                  pathname.startsWith("/messages")
                    ? "bg-cream/10 text-gold-300"
                    : "text-cream-75 hover:bg-cream/10 hover:text-cream",
                )}
              >
                <MessageSquare className="size-[18px]" aria-hidden="true" />
              </Link>
            ) : null}

            <Link
              href="/list"
              aria-current={pathname.startsWith("/list") ? "page" : undefined}
              className={cn(
                "hidden h-9 shrink-0 items-center whitespace-nowrap rounded-full border px-3.5 text-[13px] font-semibold transition-colors min-[921px]:inline-flex",
                pathname.startsWith("/list")
                  ? "border-gold-400/60 bg-gold-15 text-gold-300"
                  : "border-cream-line bg-cream/10 text-cream hover:border-gold-400/50 hover:bg-cream/15",
              )}
            >
              List a service
            </Link>

            <div className="max-[480px]:hidden">
              <React.Suspense fallback={<div className="h-9 w-24 rounded-full bg-cream/10" />}>
                <HeaderAuthSlot />
              </React.Suspense>
            </div>

            <motion.button
              type="button"
              whileTap={{ scale: 0.94 }}
              aria-label={mobileOpen ? "Close menu" : "Menu"}
              aria-expanded={mobileOpen}
              onClick={() => setMobileOpen((prev) => !prev)}
              className="inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-cream-75 transition-colors hover:bg-cream/10 hover:text-cream min-[921px]:hidden"
            >
              {mobileOpen ? (
                <X className="size-5" aria-hidden="true" />
              ) : (
                <Menu className="size-5" aria-hidden="true" />
              )}
            </motion.button>
          </div>
        </div>
      </header>

      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            aria-label="Mobile menu"
            initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
            transition={
              shouldReduceMotion
                ? { duration: 0.18 }
                : { type: "spring", bounce: 0, duration: 0.28 }
            }
            className="apple-glass-header fixed inset-x-0 top-[var(--sv-hdr-h)] z-[99] flex flex-col gap-1 border-t border-cream-line px-5 pt-3.5 pb-5 text-cream shadow-[0_24px_40px_rgba(7,30,22,0.5)] min-[921px]:hidden"
          >
            <button
              type="button"
              aria-expanded={mobileBrowseOpen}
              onClick={() => setMobileBrowseOpen((prev) => !prev)}
              className="flex cursor-pointer items-center justify-between rounded-[10px] bg-gold-15 px-2.5 py-3 text-base font-semibold text-gold-400"
            >
              <span>Browse</span>
              <ChevronDown
                className={cn(
                  "size-4 transition-transform duration-200",
                  mobileBrowseOpen && "rotate-180",
                )}
                strokeWidth={2}
                aria-hidden="true"
              />
            </button>
            {mobileBrowseOpen && (
              <div className="mb-1 max-h-[45vh] overflow-y-auto rounded-[12px] bg-surface p-3 text-ink">
                <p className="px-2 pb-1.5 text-[11px] font-bold tracking-[0.09em] uppercase text-mut">
                  Services
                </p>
                <ul className="flex flex-col gap-0.5">
                  {BROWSE_SERVICES.map((item) => {
                    const Icon = item.icon;
                    return (
                      <li key={item.label}>
                        <Link
                          href={item.href}
                          onClick={() => {
                            setMobileBrowseOpen(false);
                            setMobileOpen(false);
                          }}
                          className="flex items-center gap-2.5 rounded-[8px] px-2 py-2 text-[14px] font-medium text-ink hover:bg-surface-2"
                        >
                          <Icon
                            className="size-4 shrink-0 text-leaf-600"
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                          <span>{item.label}</span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
                <p className="px-2 pt-3 pb-1.5 text-[11px] font-bold tracking-[0.09em] uppercase text-mut">
                  Market &amp; Places
                </p>
                <ul className="flex flex-col gap-0.5">
                  {BROWSE_MARKET_PLACES.map((item) => {
                    const Icon = item.icon;
                    return (
                      <li key={item.label}>
                        <Link
                          href={item.href}
                          onClick={() => {
                            setMobileBrowseOpen(false);
                            setMobileOpen(false);
                          }}
                          className="flex items-center gap-2.5 rounded-[8px] px-2 py-2 text-[14px] font-medium text-ink hover:bg-surface-2"
                        >
                          <Icon
                            className="size-4 shrink-0 text-leaf-600"
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                          <span>{item.label}</span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
            {NAV_ITEMS.map((item) => {
              const isActive = pathname.startsWith(item.href);

              return (
                <Link
                  key={item.label}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={cn(
                    "flex items-center gap-2.5 rounded-[10px] px-2.5 py-3 text-base font-semibold",
                    isActive ? "bg-gold-15 text-gold-400" : "text-cream-85 hover:bg-cream/10",
                  )}
                >
                  <span>{item.label}</span>
                </Link>
              );
            })}
            <div className="mt-2.5 flex flex-col gap-2.5 border-t border-cream-line pt-3">
              <Link
                href="/list"
                onClick={() => setMobileOpen(false)}
                className="flex items-center justify-center rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-4 py-2.5 text-sm font-bold text-gold-ink shadow-gold"
              >
                + List a service or product
              </Link>
              <div className="flex justify-center">
                <React.Suspense fallback={<div className="h-9 w-28 rounded-full bg-cream/10" />}>
                  <HeaderAuthSlot />
                </React.Suspense>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
