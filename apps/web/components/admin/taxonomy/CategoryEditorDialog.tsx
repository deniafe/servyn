"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import type { CategoryNodeDto, CategoryTint } from "@servyn/shared";
import { CATEGORY_ICON_KEYS } from "@servyn/shared";
import { createCategoryAction, updateCategoryAction } from "@/app/(admin)/admin/taxonomy/actions";

const TINTS: ReadonlyArray<{ key: CategoryTint; bg: string }> = [
  { key: "peach", bg: "bg-peach" },
  { key: "blush", bg: "bg-blush" },
  { key: "mint", bg: "bg-mint" },
  { key: "sky", bg: "bg-sky" },
  { key: "lav", bg: "bg-lav" },
  { key: "butter", bg: "bg-butter" },
  { key: "rose", bg: "bg-rose" },
  { key: "sage", bg: "bg-sage" },
];

function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50);
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** When editing, provide the existing node. When creating, provide `null`. */
  node: CategoryNodeDto | null;
  /** Parent node — for subcategory creation. */
  parentNode?: CategoryNodeDto | null;
  /** Default kind for new categories. */
  defaultKind?: "service" | "product";
}

export function CategoryEditorDialog({
  open,
  onOpenChange,
  node,
  parentNode,
  defaultKind = "service",
}: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {node !== null
              ? "Edit category"
              : parentNode
                ? `Add subcategory under "${parentNode.name}"`
                : "Add category"}
          </DialogTitle>
        </DialogHeader>
        {/* Key forces remount and resets all state when node/parentNode changes. */}
        <CategoryEditorForm
          key={node?.id ?? `new-${parentNode?.id ?? "root"}`}
          node={node}
          parentNode={parentNode}
          defaultKind={defaultKind}
          onClose={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}

function CategoryEditorForm({
  node,
  parentNode,
  defaultKind,
  onClose,
}: {
  node: CategoryNodeDto | null;
  parentNode?: CategoryNodeDto | null;
  defaultKind: "service" | "product";
  onClose: () => void;
}) {
  const router = useRouter();
  const isEditing = node !== null;

  const [name, setName] = React.useState(node?.name ?? "");
  const [slug, setSlug] = React.useState(node?.slug ?? "");
  const [slugEdited, setSlugEdited] = React.useState(isEditing);
  const [description, setDescription] = React.useState(node?.description ?? "");
  const [tint, setTint] = React.useState<CategoryTint | "">(node?.tint ?? "");
  const [icon, setIcon] = React.useState(node?.icon ?? "");
  const [trustTier, setTrustTier] = React.useState<"standard" | "enhanced">(
    node?.trustTier ?? "standard",
  );
  const [kind, setKind] = React.useState<"service" | "product">(node?.kind ?? defaultKind);
  const [active, setActive] = React.useState<boolean>(node?.active ?? true);
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    const formData = new FormData();
    if (isEditing && node) {
      formData.set("id", node.id);
    }
    formData.set("name", name);
    formData.set("slug", displaySlug);
    if (!isEditing) formData.set("kind", kind);
    if (parentNode?.id) formData.set("parentId", parentNode.id);
    formData.set("trustTier", trustTier);
    if (description.trim()) formData.set("description", description.trim());
    if (tint) formData.set("tint", tint);
    if (icon) formData.set("icon", icon);
    if (isEditing) formData.set("active", String(active));

    const result = isEditing
      ? await updateCategoryAction(formData)
      : await createCategoryAction(formData);

    setSubmitting(false);
    if (!result.ok) {
      setError(result.error ?? "Something went wrong");
      return;
    }
    onClose();
    router.refresh();
  }

  // Auto-derive slug from name when user hasn't manually edited it.
  const displaySlug = !slugEdited && name ? slugify(name) : slug;

  return (
    <form
      onSubmit={(e) => {
        void handleSubmit(e);
      }}
      className="space-y-4"
    >
      {/* Name */}
      <div className="space-y-1.5">
        <Label htmlFor="cat-name">Name</Label>
        <Input
          id="cat-name"
          name="name"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            if (!slugEdited) setSlug(slugify(e.target.value));
          }}
          placeholder="e.g. Hair & Beauty"
          required
          className="bg-surface-2 border-line-2 focus:border-gold-500"
        />
      </div>

      {/* Slug */}
      <div className="space-y-1.5">
        <Label htmlFor="cat-slug">Slug</Label>
        <Input
          id="cat-slug"
          name="slug"
          value={displaySlug}
          onChange={(e) => {
            setSlug(slugify(e.target.value));
            setSlugEdited(true);
          }}
          placeholder="hair-beauty"
          required
          className="bg-surface-2 border-line-2 focus:border-gold-500 text-[13px]"
        />
        <p className="text-[11.5px] text-mut">
          Used in URLs. Globally unique across all categories.
        </p>
      </div>

      {/* Description */}
      <div className="space-y-1.5">
        <Label htmlFor="cat-desc">
          Description <span className="text-mut">(optional)</span>
        </Label>
        <Textarea
          id="cat-desc"
          name="description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Brief description shown on the category index page (also used for SEO)."
          rows={3}
          className="bg-surface-2 border-line-2 focus:border-gold-500 resize-none"
        />
      </div>

      {/* Kind — only on create */}
      {!isEditing && !parentNode && (
        <div className="space-y-1.5">
          <Label htmlFor="cat-kind">Kind</Label>
          <Select value={kind} onValueChange={(v) => setKind(v as "service" | "product")}>
            <SelectTrigger
              id="cat-kind"
              className="bg-surface-2 border-line-2 focus:border-gold-500"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="service">Service</SelectItem>
              <SelectItem value="product">Product</SelectItem>
            </SelectContent>
          </Select>
        </div>
      )}

      {/* Trust tier */}
      <div className="space-y-1.5">
        <Label htmlFor="cat-trust">Trust tier</Label>
        <Select value={trustTier} onValueChange={(v) => setTrustTier(v as "standard" | "enhanced")}>
          <SelectTrigger
            id="cat-trust"
            className="bg-surface-2 border-line-2 focus:border-gold-500"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="standard">Standard</SelectItem>
            <SelectItem value="enhanced">
              Enhanced — enables additional provider checks for this category
            </SelectItem>
          </SelectContent>
        </Select>
        <p className="text-[11.5px] text-mut">
          Enhanced enables additional verification checks for providers in this category. Servyn
          does not certify suitability.
        </p>
      </div>

      {/* Tint */}
      <div className="space-y-1.5">
        <Label>
          Tile tint <span className="text-mut">(optional)</span>
        </Label>
        <div className="flex flex-wrap gap-2">
          {TINTS.map(({ key, bg }) => (
            <button
              key={key}
              type="button"
              onClick={() => setTint(tint === key ? "" : key)}
              className={cn(
                "size-7 rounded-full border-2 transition-[border-color,transform] duration-150",
                bg,
                tint === key
                  ? "border-leaf-900 scale-110"
                  : "border-transparent hover:border-line-2",
              )}
              aria-label={`Tint: ${key}`}
              aria-pressed={tint === key}
            />
          ))}
          {tint && (
            <button
              type="button"
              onClick={() => setTint("")}
              className="rounded-full border border-line-2 px-2 py-0.5 text-[11.5px] text-mut hover:text-ink"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {/* Icon */}
      <div className="space-y-1.5">
        <Label htmlFor="cat-icon">
          Icon <span className="text-mut">(optional)</span>
        </Label>
        <Select
          value={icon || "__none__"}
          onValueChange={(v) => setIcon(v === "__none__" ? "" : v)}
        >
          <SelectTrigger id="cat-icon" className="bg-surface-2 border-line-2 focus:border-gold-500">
            <SelectValue placeholder="Select an icon" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__none__">— None —</SelectItem>
            {CATEGORY_ICON_KEYS.map((key) => (
              <SelectItem key={key} value={key}>
                {key}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Active toggle (edit mode) */}
      {isEditing && (
        <label className="flex cursor-pointer items-center gap-2.5 rounded-md border border-line bg-surface-2 px-3 py-2 text-[13px] font-medium text-ink">
          <input
            type="checkbox"
            checked={active}
            onChange={(e) => setActive(e.target.checked)}
            className="size-4 accent-leaf-600"
          />
          <span>Active (visible on public category pages &amp; filter rails)</span>
        </label>
      )}

      {error && (
        <p
          role="alert"
          className="rounded-md border border-danger/30 bg-blush px-3 py-2 text-[13px] text-blush-d"
        >
          {error}
        </p>
      )}

      {/* Active toggle (edit mode) */}
      {isEditing && (
        <label className="flex cursor-pointer items-center gap-2.5 rounded-md border border-line bg-surface-2 px-3 py-2 text-[13px] font-medium text-ink">
          <input
            type="checkbox"
            checked={active}
            onChange={(e) => setActive(e.target.checked)}
            className="size-4 accent-leaf-600"
          />
          <span>Active (visible on public category pages &amp; filter rails)</span>
        </label>
      )}

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>
          Cancel
        </Button>
        <Button
          type="submit"
          disabled={submitting}
          className="bg-linear-to-b from-grad-gold-1 to-grad-gold-2 text-gold-ink shadow-gold"
        >
          {submitting ? "Saving…" : isEditing ? "Save changes" : "Create category"}
        </Button>
      </DialogFooter>
    </form>
  );
}
