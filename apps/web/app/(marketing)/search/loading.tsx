import { ServicesWorkspaceSkeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="flex min-h-screen flex-col bg-cream">
      <main className="flex-1 pt-[var(--sv-hdr-h)]">
        <ServicesWorkspaceSkeleton />
      </main>
    </div>
  );
}
