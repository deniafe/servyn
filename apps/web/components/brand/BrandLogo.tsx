import Image from "next/image";
import { cn } from "@/lib/utils";

export interface BrandLogoProps {
  /** Tailwind height class, e.g. `h-9`. Width follows the logo's aspect ratio. */
  className?: string;
  priority?: boolean;
}

/**
 * Servyn logo for dark (leaf) surfaces. The wordmark's dark green is
 * recoloured to cream in this variant so it stays legible on `leaf-900`.
 */
export function BrandLogo({ className, priority = false }: BrandLogoProps) {
  return (
    <Image
      src="/brand/servyn-logo-light.png"
      alt="Servyn"
      width={912}
      height={231}
      priority={priority}
      className={cn("h-9 w-auto", className)}
    />
  );
}
