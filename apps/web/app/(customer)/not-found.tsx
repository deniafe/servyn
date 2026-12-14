import Link from "next/link";

export default function CustomerNotFound() {
  return (
    <div className="mx-auto max-w-[540px] rounded-lg border border-line bg-surface p-10 text-center shadow-soft">
      <p className="font-serif text-[4.5rem] font-semibold leading-none text-leaf-900 opacity-15 select-none">
        404
      </p>
      <h1 className="mt-3 font-serif text-[1.5rem] font-semibold leading-tight text-ink">
        Page not found
      </h1>
      <p className="mt-2 text-[14px] leading-[1.6] text-mut">
        This booking or service page doesn&apos;t exist or is no longer available.
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <Link
          href="/dashboard"
          className="inline-flex items-center justify-center rounded-full bg-leaf-800 px-5 py-2.5 text-[13.5px] font-semibold text-cream transition-colors hover:bg-leaf-700"
        >
          Go to dashboard
        </Link>
        <Link
          href="/services"
          className="inline-flex items-center justify-center rounded-full border border-line-2 bg-surface-2 px-5 py-2.5 text-[13.5px] font-semibold text-ink-2 transition-colors hover:text-ink"
        >
          Browse services →
        </Link>
      </div>
    </div>
  );
}
