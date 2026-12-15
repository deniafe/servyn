import Image from "next/image";
import { cn } from "@/lib/utils";

export interface ServynSpinnerProps {
  size?: "sm" | "md" | "lg";
  label?: string;
  className?: string;
}

const SIZE_CLASSES: Record<"sm" | "md" | "lg", { outer: string; inner: string; logo: string }> = {
  sm: { outer: "size-9", inner: "size-6", logo: "h-3.5" },
  md: { outer: "size-14", inner: "size-10", logo: "h-5" },
  lg: { outer: "size-20", inner: "size-14", logo: "h-7" },
};

/**
 * Branded loading spinner featuring the Servyn emblem inside an animated
 * leaf-and-gold ring. Respects `prefers-reduced-motion`.
 */
export function ServynSpinner({
  size = "md",
  label = "Loading…",
  className,
}: ServynSpinnerProps) {
  const dims = SIZE_CLASSES[size];

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn("inline-flex flex-col items-center justify-center gap-3", className)}
    >
      <div className={cn("relative flex items-center justify-center", dims.outer)}>
        <span
          aria-hidden="true"
          className="absolute inset-0 animate-spin rounded-full border-[2.5px] border-leaf-900/15 border-t-gold-500 border-r-leaf-700 motion-reduce:animate-none"
        />
        <span
          className={cn(
            "relative flex items-center justify-center rounded-full bg-surface shadow-soft",
            dims.inner,
          )}
        >
          <Image
            src="/brand/servyn-logo.png"
            alt=""
            width={912}
            height={231}
            priority
            className={cn("w-auto animate-pulse object-contain px-1 motion-reduce:animate-none", dims.logo)}
          />
        </span>
      </div>
      <span className="sr-only">{label}</span>
    </div>
  );
}

export function ServynPageLoader({ label = "Loading Servyn…" }: { label?: string }) {
  return (
    <div className="flex min-h-[60vh] w-full flex-col items-center justify-center bg-cream px-6 py-16">
      <ServynSpinner size="lg" label={label} />
      <p className="mt-3 text-[13px] font-medium tracking-wide text-mut">{label}</p>
    </div>
  );
}
