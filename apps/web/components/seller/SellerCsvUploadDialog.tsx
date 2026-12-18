"use client";

import * as React from "react";
import { Dialog } from "radix-ui";
import { Upload, X } from "lucide-react";
import { useRouter } from "next/navigation";
import type { ProductDto } from "@servyn/shared";

interface Props {
  categories: Record<string, string>; // categoryId -> name
  onImported: (created: ProductDto[]) => void;
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i]!;
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

/** Parse a GBP price string (e.g. "14.99" or "£14.99") directly to integer pence without floats. */
function parsePriceMinor(raw: string | undefined): number | null {
  if (!raw) return null;
  const cleaned = raw.trim().replace(/^£/, "").replace(/,/g, "");
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(cleaned);
  if (!match) return null;
  const pounds = Number.parseInt(match[1] ?? "0", 10);
  const frac = (match[2] ?? "").padEnd(2, "0");
  const pence = Number.parseInt(frac, 10);
  const total = pounds * 100 + pence;
  return total > 0 ? total : null;
}

function isProductDto(val: unknown): val is ProductDto {
  if (typeof val !== "object" || val === null) return false;
  return (
    "id" in val &&
    typeof val.id === "string" &&
    "title" in val &&
    typeof val.title === "string" &&
    "priceMinor" in val &&
    typeof val.priceMinor === "number"
  );
}

function extractCreatedProduct(raw: unknown): ProductDto | null {
  if (typeof raw !== "object" || raw === null) return null;
  if (!("ok" in raw) || raw.ok !== true) return null;
  if (!("data" in raw) || typeof raw.data !== "object" || raw.data === null) return null;
  if (!("product" in raw.data) || !isProductDto(raw.data.product)) {
    return null;
  }
  return raw.data.product;
}

export function SellerCsvUploadDialog({ categories, onImported }: Props) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [csvText, setCsvText] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [resultMsg, setResultMsg] = React.useState<string | null>(null);
  const [hasCreated, setHasCreated] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const defaultCategoryId = Object.keys(categories)[0] ?? "";

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setCsvText(text);
    setError(null);
    setResultMsg(null);
  }

  async function handleImport(e: React.FormEvent) {
    e.preventDefault();
    if (!csvText.trim()) {
      setError("Please select or paste a CSV file first.");
      return;
    }
    if (!defaultCategoryId) {
      setError("No product categories available.");
      return;
    }

    const lines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) {
      setError("CSV is empty.");
      return;
    }

    const firstCols = parseCsvLine(lines[0]!).map((c) => c.trim().toLowerCase());
    const hasHeader =
      firstCols.includes("title") || firstCols.includes("name") || firstCols.includes("price_gbp") || firstCols.includes("price");
    const dataLines = hasHeader ? lines.slice(1) : lines;

    const findColIdx = (candidates: string[], fallback: number): number => {
      if (!hasHeader) return fallback;
      const idx = firstCols.findIndex((h) => candidates.includes(h));
      return idx >= 0 ? idx : fallback;
    };
    const titleIdx = findColIdx(["title", "name"], 0);
    const descIdx = findColIdx(["description", "desc"], 1);
    const priceIdx = findColIdx(["price_gbp", "price"], 2);
    const stockIdx = findColIdx(["stock", "qty", "quantity"], 3);
    const catIdx = findColIdx(["category", "category_id"], 4);

    if (dataLines.length === 0) {
      setError("No product rows found after header.");
      return;
    }

    setSubmitting(true);
    setError(null);
    setResultMsg(null);
    setHasCreated(false);

    const created: ProductDto[] = [];
    let failed = 0;

    for (const line of dataLines.slice(0, 50)) {
      const cols = parseCsvLine(line);
      const titleRaw = cols[titleIdx];
      const descRaw = cols[descIdx];
      const priceRaw = cols[priceIdx];
      const stockRaw = cols[stockIdx];
      const catRaw = cols[catIdx];
      const title = (titleRaw ?? "").trim().slice(0, 120);
      const description = ((descRaw ?? title).trim() || title).slice(0, 2000);
      const priceMinor = parsePriceMinor(priceRaw);
      const stock = Number.parseInt(stockRaw ?? "0", 10);
      const matchedCatId =
        Object.entries(categories).find(
          ([id, name]) =>
            id === catRaw || name.toLowerCase() === (catRaw ?? "").toLowerCase(),
        )?.[0] ?? defaultCategoryId;

      if (
        title.length < 2 ||
        priceMinor === null ||
        !Number.isFinite(stock) ||
        stock < 0
      ) {
        failed += 1;
        continue;
      }

      try {
        const res = await fetch("/api/v1/vendor/products", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            categoryId: matchedCatId,
            title,
            description:
              description.length >= 10
                ? description
                : `${description} — handcrafted African product`,
            priceMinor,
            stock,
          }),
        });
        const raw: unknown = await res.json().catch(() => null);
        const product = res.ok ? extractCreatedProduct(raw) : null;
        if (product) {
          created.push(product);
        } else {
          failed += 1;
        }
      } catch {
        failed += 1;
      }
    }

    setSubmitting(false);
    if (created.length > 0) {
      setHasCreated(true);
      onImported(created);
      router.refresh();
    }
    setResultMsg(
      `Imported ${created.length} product${created.length === 1 ? "" : "s"} as drafts${
        failed > 0 ? ` (${failed} skipped)` : ""
      }.`,
    );
  }

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <button
          type="button"
          className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-line-2 bg-surface px-4 py-2 text-[13px] font-semibold text-ink-2 hover:border-leaf-500 hover:bg-leaf-50"
        >
          <Upload className="size-4" aria-hidden="true" />
          Bulk upload CSV
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-240 bg-leaf-950/55 backdrop-blur-xs" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-240 w-[min(520px,94vw)] -translate-x-1/2 -translate-y-1/2 rounded-lg border border-line bg-surface p-6 shadow-modal">
          <div className="mb-4 flex items-start justify-between gap-2">
            <div>
              <Dialog.Title className="font-serif text-[1.1rem] font-semibold text-ink">
                Bulk upload products (CSV)
              </Dialog.Title>
              <p className="mt-1 text-[12.5px] text-mut">
                Columns:{" "}
                <code className="font-sans font-medium text-ink-2">
                  title,description,price_gbp,stock,category
                </code>{" "}
                (max 50 rows, imported as drafts).
              </p>
            </div>
            <Dialog.Close aria-label="Close" className="rounded-full p-1 text-mut hover:text-ink">
              <X className="size-4" aria-hidden="true" />
            </Dialog.Close>
          </div>

          <form onSubmit={(e) => void handleImport(e)} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-[12.5px] font-semibold text-ink-2">
                Upload CSV file
              </label>
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={(e) => void handleFileChange(e)}
                className="block w-full text-[13px] text-ink-2 file:mr-3 file:rounded-full file:border-0 file:bg-leaf-50 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-leaf-700 hover:file:bg-leaf-100"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-[12.5px] font-semibold text-ink-2">
                Or paste CSV rows
              </label>
              <textarea
                rows={5}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                placeholder={"title,description,price_gbp,stock,category\nShea Butter 500g,Raw unrefined shea butter from Ghana,14.99,12,Beauty & Hair Care"}
                className="w-full rounded-sm border border-line-2 bg-surface-2 px-3 py-2 text-[12.5px] text-ink focus:border-gold-500 focus:outline-none"
              />
            </div>

            {error && (
              <p className="rounded-md bg-blush px-3 py-2 text-[12.5px] font-semibold text-blush-d">
                {error}
              </p>
            )}
            {resultMsg && (
              <p
                className={`rounded-md px-3 py-2 text-[12.5px] font-semibold ${
                  hasCreated ? "bg-mint text-mint-d" : "bg-blush text-blush-d"
                }`}
              >
                {resultMsg}
              </p>
            )}

            <div className="flex justify-end gap-2">
              <Dialog.Close className="cursor-pointer rounded-full border border-line-2 bg-surface-2 px-4 py-2 text-[13px] font-semibold text-ink-2">
                Close
              </Dialog.Close>
              <button
                type="submit"
                disabled={submitting}
                className="cursor-pointer rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-5 py-2 text-[13px] font-semibold text-gold-ink shadow-gold hover:brightness-105 disabled:opacity-60"
              >
                {submitting ? "Importing…" : "Import products"}
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
