import type { Metadata } from "next";
import { SiteHeader } from "@/components/home/SiteHeader";
import { SiteFooter } from "@/components/home/SiteFooter";
import { CartPageClient } from "@/components/cart/CartPageClient";

export const metadata: Metadata = {
  title: "Your basket — Servyn",
  robots: { index: false, follow: false },
};

export default function CartPage() {
  return (
    <>
      <SiteHeader />
      <main className="min-h-screen bg-cream py-10">
        <div className="mx-auto max-w-[1240px] px-6 max-[720px]:px-4">
          <CartPageClient />
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
