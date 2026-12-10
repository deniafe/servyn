import Link from "next/link";
import { SiteHeader } from "@/components/home/SiteHeader";
import { SiteFooter } from "@/components/home/SiteFooter";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col bg-cream text-ink">
      <SiteHeader />

      <main className="flex flex-1 flex-col items-center justify-center px-6 pt-[var(--sv-hdr-h)] pb-24 text-center">
        <p className="font-serif text-[7rem] font-semibold leading-none text-leaf-900 opacity-15 select-none">
          404
        </p>
        <h1 className="mt-4 font-serif text-[clamp(1.6rem,3vw,2.2rem)] font-semibold leading-tight text-ink">
          Page not found
        </h1>
        <p className="mt-3 max-w-[42ch] text-[15px] leading-[1.6] text-mut">
          The page you&apos;re looking for doesn&apos;t exist or has been moved.
        </p>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
          <Link
            href="/"
            className="inline-flex items-center justify-center rounded-full bg-leaf-800 px-6 py-3 text-sm font-semibold text-cream hover:bg-leaf-700 active:scale-[0.97] transition-colors"
          >
            Back to home
          </Link>
          <Link
            href="/services"
            className="inline-flex items-center justify-center text-sm font-semibold text-leaf-700 hover:text-leaf-900 transition-colors"
          >
            Browse services →
          </Link>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
