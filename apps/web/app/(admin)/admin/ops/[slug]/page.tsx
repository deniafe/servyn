import "server-only";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import fs from "node:fs";
import path from "node:path";
import { requireAdminPermission } from "@/lib/auth";
import { AdminForbiddenCard } from "@/components/admin/AdminForbiddenCard";

const VALID_SLUGS = ["complaints", "moderation", "payment-exceptions"] as const;
type PlaybookSlug = (typeof VALID_SLUGS)[number];

const TITLES: Record<PlaybookSlug, string> = {
  complaints: "Complaints & Dispute Handling Playbook",
  moderation: "Listing & Content Moderation Playbook",
  "payment-exceptions": "Payment Exception & Stuck-Payment Playbook",
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const title = TITLES[slug as PlaybookSlug] ?? "Ops Playbook";
  return {
    title: `${title} — Admin`,
    robots: { index: false, follow: false },
  };
}

/** Strip YAML frontmatter and return raw body. */
function stripFrontmatter(raw: string): string {
  if (raw.startsWith("---")) {
    const end = raw.indexOf("---", 3);
    if (end !== -1) return raw.slice(end + 3).trimStart();
  }
  return raw;
}

/** Very simple MDX/Markdown → JSX renderer (no deps needed). */
function renderMarkdown(text: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const lines = text.split("\n");
  let i = 0;
  let key = 0;

  while (i < lines.length) {
    const line = lines[i] ?? "";

    if (line.startsWith("## ")) {
      nodes.push(
        <h2
          key={key++}
          className="mt-8 font-serif text-[1.15rem] font-semibold text-ink first:mt-0"
        >
          {line.slice(3)}
        </h2>,
      );
      i++;
    } else if (line.startsWith("# ")) {
      // Skip top-level h1 — the page header carries it
      i++;
    } else if (line.startsWith("### ")) {
      nodes.push(
        <h3 key={key++} className="mt-5 text-[14px] font-semibold text-ink">
          {line.slice(4)}
        </h3>,
      );
      i++;
    } else if (line.startsWith("- ")) {
      // Collect list items
      const items: string[] = [];
      while (i < lines.length && (lines[i] ?? "").startsWith("- ")) {
        items.push((lines[i] ?? "").slice(2));
        i++;
      }
      nodes.push(
        <ul key={key++} className="mt-2 space-y-1 pl-5 text-[13.5px] text-ink-2">
          {items.map((item, j) => (
            <li key={j} className="list-disc">
              {item}
            </li>
          ))}
        </ul>,
      );
    } else if (/^\d+\./.test(line)) {
      // Collect numbered list
      const items: string[] = [];
      while (i < lines.length && /^\d+\./.test(lines[i] ?? "")) {
        items.push((lines[i] ?? "").replace(/^\d+\.\s*/, ""));
        i++;
      }
      nodes.push(
        <ol key={key++} className="mt-2 space-y-1 pl-5 text-[13.5px] text-ink-2">
          {items.map((item, j) => (
            <li key={j} className="list-decimal">
              {item.replace(/\*\*(.*?)\*\*/g, "$1")}
            </li>
          ))}
        </ol>,
      );
    } else if (line.trim() === "") {
      i++;
    } else {
      nodes.push(
        <p key={key++} className="mt-3 text-[13.5px] leading-[1.6] text-ink-2">
          {line}
        </p>,
      );
      i++;
    }
  }

  return nodes;
}

interface Props {
  params: Promise<{ slug: string }>;
}

export default async function AdminOpsSlugPage({ params }: Props) {
  const gate = await requireAdminPermission("admin.ops.read");
  if (!gate.allowed) return <AdminForbiddenCard />;

  const { slug } = await params;

  if (!VALID_SLUGS.includes(slug as PlaybookSlug)) notFound();

  const mdxPath = path.join(
    process.cwd(),
    "..",
    "..",
    "content",
    "admin-ops",
    `${slug}.mdx`,
  );

  let raw: string;
  try {
    raw = fs.readFileSync(mdxPath, "utf-8");
  } catch {
    notFound();
  }

  const body = stripFrontmatter(raw);
  const title = TITLES[slug as PlaybookSlug];

  return (
    <div>
      <Link
        href="/admin/ops"
        className="mb-6 inline-flex items-center gap-1.5 text-[13px] font-medium text-mut hover:text-ink"
      >
        <ArrowLeft className="size-3.5" strokeWidth={1.75} />
        Ops playbooks
      </Link>

      <div className="mb-7">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-gold-600">
          Admin console · Ops playbook
        </p>
        <h1 className="mt-1 font-serif text-[clamp(1.5rem,2.5vw,2rem)] font-semibold text-ink">
          {title}
        </h1>
      </div>

      <div className="max-w-[720px] rounded-lg border border-line bg-surface p-7 shadow-soft">
        {renderMarkdown(body)}
      </div>
    </div>
  );
}
