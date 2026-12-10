"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Pencil,
  Plus,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { CategoryNodeDto, LocationDto } from "@servyn/shared";
import { CategoryEditorDialog } from "./CategoryEditorDialog";
import { LocationsPanel } from "./LocationsPanel";
import {
  reorderCategoryAction,
  toggleCategoryActiveAction,
  deleteCategoryAction,
} from "@/app/(admin)/admin/taxonomy/actions";

type TaxonomyKind = "service" | "product";

const TINT_BG: Readonly<Record<string, string>> = {
  peach: "bg-peach",
  blush: "bg-blush",
  mint: "bg-mint",
  sky: "bg-sky",
  lav: "bg-lav",
  butter: "bg-butter",
  rose: "bg-rose",
  sage: "bg-sage",
};

// ─── Category row ─────────────────────────────────────────────────────────────

function CategoryRow({
  node,
  isFirst,
  isLast,
  depth,
  onEdit,
  onAddChild,
}: {
  node: CategoryNodeDto;
  isFirst: boolean;
  isLast: boolean;
  depth: number;
  onEdit: (node: CategoryNodeDto) => void;
  onAddChild: (parent: CategoryNodeDto) => void;
}) {
  const router = useRouter();
  const [expanded, setExpanded] = React.useState(true);
  const [busy, setBusy] = React.useState(false);
  const [actionError, setActionError] = React.useState<string | null>(null);

  const hasChildren = node.children.length > 0;

  async function handleReorder(direction: "up" | "down") {
    setBusy(true);
    setActionError(null);
    const result = await reorderCategoryAction(node.id, direction);
    setBusy(false);
    if (!result.ok) {
      setActionError(result.error ?? "Reorder failed");
      return;
    }
    router.refresh();
  }

  async function handleToggleActive() {
    setBusy(true);
    setActionError(null);
    const result = await toggleCategoryActiveAction(node.id, !node.active);
    setBusy(false);
    if (!result.ok) {
      setActionError(result.error ?? "Status update failed");
      return;
    }
    router.refresh();
  }

  async function handleDelete() {
    if (
      !window.confirm(`Delete "${node.name}"? This will fail if it has listings or subcategories.`)
    )
      return;
    setBusy(true);
    setActionError(null);
    const result = await deleteCategoryAction(node.id);
    setBusy(false);
    if (!result.ok) {
      setActionError(result.error ?? "Delete failed");
      return;
    }
    router.refresh();
  }

  return (
    <div>
      <div
        className={cn(
          "group flex items-center gap-2 rounded-md px-3 py-2.5 transition-colors hover:bg-surface-2",
          depth > 0 && "ml-6 border-l-2 border-line pl-4",
          !node.active && "opacity-55",
        )}
      >
        {/* Expand toggle */}
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="shrink-0 text-mut hover:text-ink"
          aria-expanded={expanded}
          aria-label={expanded ? "Collapse" : "Expand"}
        >
          {hasChildren ? (
            expanded ? (
              <ChevronDown className="size-4" aria-hidden="true" />
            ) : (
              <ChevronRight className="size-4" aria-hidden="true" />
            )
          ) : (
            <span className="inline-block size-4" />
          )}
        </button>

        {/* Tint dot */}
        {node.tint && (
          <span
            aria-hidden="true"
            className={cn("size-3 shrink-0 rounded-full", TINT_BG[node.tint] ?? "bg-mint")}
          />
        )}

        {/* Name + badges */}
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <span className="truncate text-[13.5px] font-medium text-ink">{node.name}</span>
          <span className="shrink-0 text-[11.5px] text-mut">{node.slug}</span>
          {node.trustTier === "enhanced" && (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-gold-100 px-2 py-0.5 text-[10.5px] font-semibold text-butter-d">
              <ShieldCheck className="size-3" aria-hidden="true" />
              Enhanced
            </span>
          )}
          {!node.active && (
            <span className="shrink-0 rounded-full bg-line px-2 py-0.5 text-[10.5px] font-semibold text-mut">
              Inactive
            </span>
          )}
          {node.children.length > 0 && (
            <span className="shrink-0 text-[11.5px] text-mut">{node.children.length} sub</span>
          )}
        </div>

        {/* Controls */}
        <div className="flex shrink-0 items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
          {/* Reorder */}
          <button
            type="button"
            onClick={() => {
              void handleReorder("up");
            }}
            disabled={isFirst || busy}
            className="rounded p-1 text-mut hover:bg-surface hover:text-ink disabled:opacity-30 disabled:cursor-not-allowed"
            aria-label="Move up"
          >
            <ChevronUp className="size-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => {
              void handleReorder("down");
            }}
            disabled={isLast || busy}
            className="rounded p-1 text-mut hover:bg-surface hover:text-ink disabled:opacity-30 disabled:cursor-not-allowed"
            aria-label="Move down"
          >
            <ChevronDown className="size-3.5" aria-hidden="true" />
          </button>

          {/* Add child */}
          {depth === 0 && (
            <button
              type="button"
              onClick={() => onAddChild(node)}
              className="rounded p-1 text-mut hover:bg-surface hover:text-leaf-700"
              aria-label={`Add subcategory under ${node.name}`}
            >
              <Plus className="size-3.5" aria-hidden="true" />
            </button>
          )}

          {/* Edit */}
          <button
            type="button"
            onClick={() => onEdit(node)}
            className="rounded p-1 text-mut hover:bg-surface hover:text-ink"
            aria-label={`Edit ${node.name}`}
          >
            <Pencil className="size-3.5" aria-hidden="true" />
          </button>

          {/* Active toggle */}
          <button
            type="button"
            onClick={() => {
              void handleToggleActive();
            }}
            disabled={busy}
            className="rounded border border-line-2 px-2 py-0.5 text-[11px] text-mut hover:text-ink transition-colors disabled:opacity-50"
          >
            {node.active ? "Deactivate" : "Activate"}
          </button>

          {/* Delete */}
          <button
            type="button"
            onClick={() => {
              void handleDelete();
            }}
            disabled={busy}
            className="rounded p-1 text-mut hover:bg-surface hover:text-danger disabled:opacity-50"
            aria-label={`Delete ${node.name}`}
          >
            <Trash2 className="size-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {actionError && <p className="ml-10 mt-0.5 text-[12px] text-danger">{actionError}</p>}

      {/* Children */}
      {hasChildren && expanded && (
        <div>
          {node.children.map((child, idx) => (
            <CategoryRow
              key={child.id}
              node={child}
              isFirst={idx === 0}
              isLast={idx === node.children.length - 1}
              depth={depth + 1}
              onEdit={onEdit}
              onAddChild={onAddChild}
            />
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Main manager ─────────────────────────────────────────────────────────────

export function TaxonomyManagerClient({
  serviceTree,
  productTree,
  locations,
}: {
  serviceTree: CategoryNodeDto[];
  productTree: CategoryNodeDto[];
  locations: LocationDto[];
}) {
  const [activeKind, setActiveKind] = React.useState<TaxonomyKind>("service");
  const [editorOpen, setEditorOpen] = React.useState(false);
  const [editingNode, setEditingNode] = React.useState<CategoryNodeDto | null>(null);
  const [addingParent, setAddingParent] = React.useState<CategoryNodeDto | null>(null);

  const tree = activeKind === "service" ? serviceTree : productTree;

  function openAdd() {
    setEditingNode(null);
    setAddingParent(null);
    setEditorOpen(true);
  }

  function openAddChild(parent: CategoryNodeDto) {
    setEditingNode(null);
    setAddingParent(parent);
    setEditorOpen(true);
  }

  function openEdit(node: CategoryNodeDto) {
    setEditingNode(node);
    setAddingParent(null);
    setEditorOpen(true);
  }

  return (
    <div className="space-y-6">
      {/* Kind switch */}
      <div className="flex gap-2">
        {(["service", "product"] as const).map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setActiveKind(k)}
            className={cn(
              "rounded-full px-4 py-1.5 text-[13px] font-semibold capitalize transition-colors",
              activeKind === k
                ? "bg-leaf-900 text-cream"
                : "bg-surface-2 border border-line-2 text-ink-2 hover:border-line hover:text-ink",
            )}
          >
            {k === "service" ? "Services" : "Products"}
          </button>
        ))}
      </div>

      {/* Tree card */}
      <div className="rounded-lg border border-line bg-surface p-5 shadow-soft">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-semibold text-[14px] text-ink">
            {activeKind === "service" ? "Service categories" : "Product categories"}
            <span className="ml-2 font-normal text-mut text-[12.5px]">
              ({tree.length} root{tree.length !== 1 ? "s" : ""})
            </span>
          </h2>
          <Button
            size="sm"
            variant="outline"
            onClick={openAdd}
            className="flex items-center gap-1.5 border-line-2 text-[12.5px]"
          >
            <Plus className="size-3.5" aria-hidden="true" />
            Add category
          </Button>
        </div>

        {tree.length > 0 ? (
          <div className="divide-y divide-line">
            {tree.map((node, idx) => (
              <CategoryRow
                key={node.id}
                node={node}
                isFirst={idx === 0}
                isLast={idx === tree.length - 1}
                depth={0}
                onEdit={openEdit}
                onAddChild={openAddChild}
              />
            ))}
          </div>
        ) : (
          <p className="text-[13.5px] text-mut">
            No {activeKind === "service" ? "service" : "product"} categories yet. Add one to get
            started.
          </p>
        )}
      </div>

      {/* Locations */}
      <div className="rounded-lg border border-line bg-surface p-5 shadow-soft">
        <LocationsPanel locations={locations} />
      </div>

      {/* Editor dialog */}
      <CategoryEditorDialog
        open={editorOpen}
        onOpenChange={setEditorOpen}
        node={editingNode}
        parentNode={addingParent}
        defaultKind={activeKind}
      />
    </div>
  );
}
