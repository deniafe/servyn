"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { MapPin, Plus, Pencil, Trash2 } from "lucide-react";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import type { LocationDto } from "@servyn/shared";
import {
  createLocationAction,
  updateLocationAction,
  toggleLocationAction,
  deleteLocationAction,
} from "@/app/(admin)/admin/taxonomy/actions";

interface AreaEditorDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  location: LocationDto | null;
  cities: LocationDto[];
}

function LocationEditorDialog({ open, onOpenChange, location, cities }: AreaEditorDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>
            {location !== null ? `Edit "${location.name}"` : "Add location"}
          </DialogTitle>
        </DialogHeader>
        <LocationEditorForm
          key={location?.slug ?? "new"}
          location={location}
          cities={cities}
          onClose={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}

function LocationEditorForm({
  location,
  cities,
  onClose,
}: {
  location: LocationDto | null;
  cities: LocationDto[];
  onClose: () => void;
}) {
  const router = useRouter();
  const isEditing = location !== null;

  const [name, setName] = React.useState(location?.name ?? "");
  const [slug, setSlug] = React.useState(location?.slug ?? "");
  const [slugEdited, setSlugEdited] = React.useState(isEditing);
  const [kind, setKind] = React.useState<"city" | "area">(location?.kind ?? "area");
  const [parentSlug, setParentSlug] = React.useState<string>(
    location?.parentSlug ?? cities[0]?.slug ?? "",
  );
  const [lat, setLat] = React.useState(String(location?.center.lat ?? ""));
  const [lng, setLng] = React.useState(String(location?.center.lng ?? ""));
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const displaySlug =
    !slugEdited && name
      ? name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-+|-+$/g, "")
          .slice(0, 50)
      : slug;

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    const formData = new FormData();
    if (isEditing) {
      formData.set("slug", location.slug);
      formData.set("name", name);
      const finalSlug = displaySlug;
      if (finalSlug !== location.slug) {
        formData.set("newSlug", finalSlug);
      }
      formData.set("lat", lat);
      formData.set("lng", lng);
    } else {
      formData.set("name", name);
      formData.set("slug", displaySlug);
      formData.set("kind", kind);
      if (kind === "area" && parentSlug) formData.set("parentSlug", parentSlug);
      formData.set("lat", lat);
      formData.set("lng", lng);
    }

    const result = isEditing
      ? await updateLocationAction(formData)
      : await createLocationAction(formData);

    setSubmitting(false);
    if (!result.ok) {
      setError(result.error ?? "Something went wrong");
      return;
    }
    onClose();
    router.refresh();
  }

  return (
    <form
      onSubmit={(e) => {
        void handleSubmit(e);
      }}
      className="space-y-3.5"
    >
      <div className="space-y-1.5">
        <Label htmlFor="loc-name">Name</Label>
        <Input
          id="loc-name"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            if (!slugEdited)
              setSlug(
                e.target.value
                  .toLowerCase()
                  .replace(/[^a-z0-9]+/g, "-")
                  .replace(/^-+|-+$/g, "")
                  .slice(0, 50),
              );
          }}
          required
          placeholder="e.g. Rusholme"
          className="bg-surface-2 border-line-2 focus:border-gold-500"
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="loc-slug">Slug</Label>
        <Input
          id="loc-slug"
          value={displaySlug}
          onChange={(e) => {
            setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""));
            setSlugEdited(true);
          }}
          required
          placeholder="rusholme"
          className="bg-surface-2 border-line-2 focus:border-gold-500 text-[13px]"
        />
      </div>

      {!isEditing && (
        <>
          <div className="space-y-1.5">
            <Label htmlFor="loc-kind">Kind</Label>
            <Select value={kind} onValueChange={(v) => setKind(v as "city" | "area")}>
              <SelectTrigger
                id="loc-kind"
                className="bg-surface-2 border-line-2 focus:border-gold-500"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="city">City</SelectItem>
                <SelectItem value="area">Area</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {kind === "area" && cities.length > 0 && (
            <div className="space-y-1.5">
              <Label htmlFor="loc-parent">City</Label>
              <Select value={parentSlug} onValueChange={setParentSlug}>
                <SelectTrigger
                  id="loc-parent"
                  className="bg-surface-2 border-line-2 focus:border-gold-500"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {cities.map((city) => (
                    <SelectItem key={city.slug} value={city.slug}>
                      {city.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
        </>
      )}

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="loc-lat">Latitude</Label>
          <Input
            id="loc-lat"
            type="number"
            step="any"
            value={lat}
            onChange={(e) => setLat(e.target.value)}
            required
            placeholder="53.48"
            className="bg-surface-2 border-line-2 focus:border-gold-500"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="loc-lng">Longitude</Label>
          <Input
            id="loc-lng"
            type="number"
            step="any"
            value={lng}
            onChange={(e) => setLng(e.target.value)}
            required
            placeholder="-2.24"
            className="bg-surface-2 border-line-2 focus:border-gold-500"
          />
        </div>
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-md border border-danger/30 bg-blush px-3 py-2 text-[13px] text-blush-d"
        >
          {error}
        </p>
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
          {submitting ? "Saving…" : isEditing ? "Save" : "Add location"}
        </Button>
      </DialogFooter>
    </form>
  );
}

// ─── Locations panel ──────────────────────────────────────────────────────────

export function LocationsPanel({ locations }: { locations: LocationDto[] }) {
  const router = useRouter();
  const [editorOpen, setEditorOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<LocationDto | null>(null);
  const [toggling, setToggling] = React.useState<string | null>(null);
  const [toggleError, setToggleError] = React.useState<string | null>(null);

  const cities = locations.filter((loc) => loc.kind === "city");
  const areas = locations.filter((loc) => loc.kind === "area");

  async function handleToggle(slug: string, active: boolean) {
    setToggling(slug);
    setToggleError(null);
    const result = await toggleLocationAction(slug, !active);
    setToggling(null);
    if (!result.ok) {
      setToggleError(result.error ?? "Could not update location status.");
      return;
    }
    router.refresh();
  }

  async function handleDelete(loc: LocationDto) {
    if (!window.confirm(`Delete location "${loc.name}"? This cannot be undone.`)) return;
    setToggling(loc.slug);
    setToggleError(null);
    const result = await deleteLocationAction(loc.slug);
    setToggling(null);
    if (!result.ok) {
      setToggleError(result.error ?? "Could not delete location.");
      return;
    }
    router.refresh();
  }

  function openAdd() {
    setEditing(null);
    setEditorOpen(true);
  }

  function openEdit(loc: LocationDto) {
    setEditing(loc);
    setEditorOpen(true);
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-[14px] text-ink">Locations</h3>
        <Button
          size="sm"
          variant="outline"
          onClick={openAdd}
          className="flex items-center gap-1.5 border-line-2 text-[12.5px]"
        >
          <Plus className="size-3.5" aria-hidden="true" />
          Add location
        </Button>
      </div>

      {toggleError && (
        <p
          role="alert"
          className="rounded-md border border-danger/30 bg-blush px-3 py-2 text-[13px] text-blush-d"
        >
          {toggleError}
        </p>
      )}

      {/* Cities */}
      {cities.map((city) => {
        const cityAreas = areas.filter((a) => a.parentSlug === city.slug);
        return (
          <div key={city.slug} className="rounded-lg border border-line bg-surface overflow-hidden">
            {/* City row */}
            <div className="flex items-center justify-between gap-3 px-4 py-3 bg-surface-2">
              <div className="flex items-center gap-2">
                <MapPin className="size-4 text-leaf-600 shrink-0" aria-hidden="true" />
                <span className="font-semibold text-[14px] text-ink">{city.name}</span>
                <span className="text-[11.5px] text-mut">{city.slug}</span>
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 text-[11px] font-semibold",
                    city.active ? "bg-mint text-mint-d" : "bg-line text-mut",
                  )}
                >
                  {city.active ? "Active" : "Inactive"}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => openEdit(city)}
                  className="rounded-md p-1.5 text-mut hover:bg-surface-2 hover:text-ink transition-colors"
                  aria-label={`Edit ${city.name}`}
                >
                  <Pencil className="size-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void handleToggle(city.slug, city.active);
                  }}
                  disabled={toggling === city.slug}
                  className="rounded-md border border-line-2 px-2.5 py-1 text-[11.5px] text-mut hover:text-ink transition-colors disabled:opacity-50"
                >
                  {city.active ? "Deactivate" : "Activate"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void handleDelete(city);
                  }}
                  disabled={toggling === city.slug}
                  className="rounded-md p-1.5 text-mut hover:bg-blush hover:text-blush-d transition-colors disabled:opacity-50"
                  aria-label={`Delete ${city.name}`}
                >
                  <Trash2 className="size-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Areas */}
            {cityAreas.length > 0 && (
              <ul className="divide-y divide-line">
                {cityAreas.map((area) => (
                  <li
                    key={area.slug}
                    className="flex items-center justify-between gap-3 px-5 py-2.5"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-[13.5px] text-ink">{area.name}</span>
                      <span className="text-[11.5px] text-mut">{area.slug}</span>
                      <span className="text-[11px] text-mut">
                        {area.center.lat.toFixed(4)}, {area.center.lng.toFixed(4)}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-[11px] font-semibold",
                          area.active ? "bg-mint text-mint-d" : "bg-line text-mut",
                        )}
                      >
                        {area.active ? "Active" : "Inactive"}
                      </span>
                      <button
                        type="button"
                        onClick={() => openEdit(area)}
                        className="rounded-md p-1.5 text-mut hover:bg-surface-2 hover:text-ink transition-colors"
                        aria-label={`Edit ${area.name}`}
                      >
                        <Pencil className="size-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void handleToggle(area.slug, area.active);
                        }}
                        disabled={toggling === area.slug}
                        className="rounded-md border border-line-2 px-2.5 py-1 text-[11.5px] text-mut hover:text-ink transition-colors disabled:opacity-50"
                      >
                        {area.active ? "Deactivate" : "Activate"}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void handleDelete(area);
                        }}
                        disabled={toggling === area.slug}
                        className="rounded-md p-1.5 text-mut hover:bg-blush hover:text-blush-d transition-colors disabled:opacity-50"
                        aria-label={`Delete ${area.name}`}
                      >
                        <Trash2 className="size-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        );
      })}

      {locations.length === 0 && <p className="text-[13.5px] text-mut">No locations seeded yet.</p>}

      <LocationEditorDialog
        open={editorOpen}
        onOpenChange={setEditorOpen}
        location={editing}
        cities={cities}
      />
    </div>
  );
}
