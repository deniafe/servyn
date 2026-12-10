import * as fs from "node:fs";
import * as path from "node:path";
import matter from "gray-matter";
import { z } from "zod";
import { createApiLogger } from "@/lib/api-guard";

const logger = createApiLogger("guides");

const GuideFrontmatterSchema = z.object({
  title: z.string().min(1),
  description: z.string().min(1),
  publishedAt: z.string().min(1),
});

export type GuideFrontmatter = z.infer<typeof GuideFrontmatterSchema>;

export interface GuideEntry {
  slug: string;
  frontmatter: GuideFrontmatter;
  readingTimeMinutes: number;
}

export interface GuideHeading {
  id: string;
  text: string;
}

const SAFE_SLUG_RE = /^[a-z0-9-]+$/;

function resolveGuidesDir(): string {
  const fromApp = path.resolve(process.cwd(), "../../content/guides");
  if (fs.existsSync(fromApp)) return fromApp;
  const fromRoot = path.resolve(process.cwd(), "content/guides");
  return fromRoot;
}

function estimateReadingTime(content: string): number {
  const wordCount = content.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(wordCount / 200));
}

export function extractHeadings(content: string): GuideHeading[] {
  const headings: GuideHeading[] = [];
  for (const line of content.split(/\r?\n/)) {
    const match = /^##\s+(.+)$/.exec(line.trim());
    if (!match?.[1]) continue;
    const text = match[1].replace(/[*_`[\]]/g, "").trim();
    const id = text
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, "")
      .trim()
      .replace(/\s+/g, "-");
    if (text && id) {
      headings.push({ id, text });
    }
  }
  return headings;
}

export function getAllGuides(): GuideEntry[] {
  try {
    const guidesDir = resolveGuidesDir();
    const files = fs.readdirSync(guidesDir).filter((f) => f.endsWith(".mdx"));
    return files
      .map((file) => {
        const slug = file.replace(/\.mdx$/, "");
        if (!SAFE_SLUG_RE.test(slug)) return null;
        const raw = fs.readFileSync(path.join(guidesDir, file), "utf-8");
        const { data, content } = matter(raw);
        const parsed = GuideFrontmatterSchema.safeParse(data);
        if (!parsed.success) return null;
        return {
          slug,
          frontmatter: parsed.data,
          readingTimeMinutes: estimateReadingTime(content),
        };
      })
      .filter((entry): entry is GuideEntry => entry !== null)
      .sort(
        (a, b) =>
          new Date(b.frontmatter.publishedAt).getTime() -
          new Date(a.frontmatter.publishedAt).getTime(),
      );
  } catch (err) {
    logger.warn("failed to read guides directory", { err: String(err) });
    return [];
  }
}

export function getGuide(slug: string): {
  frontmatter: GuideFrontmatter;
  content: string;
  readingTimeMinutes: number;
} | null {
  if (!SAFE_SLUG_RE.test(slug)) return null;
  try {
    const guidesDir = resolveGuidesDir();
    const filePath = path.join(guidesDir, `${slug}.mdx`);
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, "utf-8");
    const { data, content } = matter(raw);
    const parsed = GuideFrontmatterSchema.safeParse(data);
    if (!parsed.success) return null;
    return {
      frontmatter: parsed.data,
      content,
      readingTimeMinutes: estimateReadingTime(content),
    };
  } catch (err) {
    logger.warn("failed to read guide", { slug, err: String(err) });
    return null;
  }
}

export function guideExists(slug: string): boolean {
  if (!SAFE_SLUG_RE.test(slug)) return false;
  try {
    const guidesDir = resolveGuidesDir();
    return fs.existsSync(path.join(guidesDir, `${slug}.mdx`));
  } catch (err) {
    logger.warn("failed to check guide existence", { slug, err: String(err) });
    return false;
  }
}
