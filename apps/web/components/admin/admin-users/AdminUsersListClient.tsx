"use client";

import * as React from "react";
import { Dialog } from "radix-ui";
import { useRouter } from "next/navigation";
import { Check, Copy, MailPlus, Pencil, UserPlus, X } from "lucide-react";
import { ADMIN_ROLES, ADMIN_ROLE_META, isGmailAddress, type AdminRole } from "@servyn/shared";
import { extractApiError } from "@/components/admin/admin-fetch";

export interface AdminUserRow {
  id: string;
  email: string;
  status: string;
  roles: string[];
  isAdmin: boolean;
  adminRoles: AdminRole[];
  promotedBy?: string | null;
  joinedAt: string; // ISO
}

export interface AdminInvitationListItem {
  id: string;
  email: string;
  adminRoles: AdminRole[];
  invitedByEmail: string | null;
  status: "pending" | "accepted" | "revoked";
  url: string;
  expiresAt: string; // ISO
}

interface Props {
  users: AdminUserRow[];
  invitations: AdminInvitationListItem[];
  currentUserId: string;
}

const INVITE_STATUS_PILL: Record<AdminInvitationListItem["status"], string> = {
  pending: "bg-butter text-butter-d",
  accepted: "bg-mint text-mint-d",
  revoked: "bg-blush text-blush-d",
};

function RoleCheckboxes({
  selected,
  onChange,
}: {
  selected: AdminRole[];
  onChange: (next: AdminRole[]) => void;
}) {
  function toggle(role: AdminRole) {
    if (selected.includes(role)) {
      onChange(selected.filter((r) => r !== role));
    } else {
      onChange([...selected, role]);
    }
  }

  return (
    <div className="space-y-2">
      {ADMIN_ROLES.map((role) => {
        const meta = ADMIN_ROLE_META[role];
        const checked = selected.includes(role);
        return (
          <label
            key={role}
            className={`flex cursor-pointer items-start gap-3 rounded-md border p-2.5 transition-colors ${
              checked ? "border-gold-400 bg-surface" : "border-line bg-surface-2 hover:bg-surface"
            }`}
          >
            <input
              type="checkbox"
              checked={checked}
              onChange={() => toggle(role)}
              className="mt-0.5 accent-leaf-800"
            />
            <div className="min-w-0">
              <span className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-bold ${meta.pillClass}`}>
                {meta.label}
              </span>
              <p className="mt-1 text-[12px] text-mut">{meta.description}</p>
            </div>
          </label>
        );
      })}
    </div>
  );
}

function ConfirmDialog({
  trigger,
  title,
  description,
  confirmLabel,
  confirmClass,
  onConfirm,
}: {
  trigger: React.ReactNode;
  title: string;
  description: string;
  confirmLabel: string;
  confirmClass: string;
  onConfirm: () => Promise<void>;
}) {
  const [open, setOpen] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function handleConfirm() {
    setLoading(true);
    setError(null);
    try {
      await onConfirm();
      setOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>{trigger}</Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[240] bg-leaf-950/55 backdrop-blur-xs" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-[240] w-[min(420px,94vw)] -translate-x-1/2 -translate-y-1/2 rounded-lg border border-line bg-surface p-6 shadow-modal">
          <div className="mb-5 flex items-start justify-between">
            <div>
              <Dialog.Title className="font-serif text-[1.1rem] font-semibold text-ink">
                {title}
              </Dialog.Title>
              <Dialog.Description className="mt-0.5 text-[13px] text-mut">
                {description}
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <button className="ml-4 rounded-md p-1 text-mut hover:text-ink" aria-label="Close">
                <X className="size-4" />
              </button>
            </Dialog.Close>
          </div>
          {error && (
            <p className="mb-4 rounded-md bg-blush px-3 py-2 text-[12.5px] text-blush-d">{error}</p>
          )}
          <div className="flex justify-end gap-2">
            <Dialog.Close asChild>
              <button className="rounded-full border border-line-2 bg-surface-2 px-4 py-2 text-[13px] font-medium text-ink-2 hover:bg-surface hover:text-ink">
                Cancel
              </button>
            </Dialog.Close>
            <button
              onClick={handleConfirm}
              disabled={loading}
              className={`rounded-full px-4 py-2 text-[13px] font-medium disabled:opacity-50 ${confirmClass}`}
            >
              {loading ? "Saving…" : confirmLabel}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function EditRolesDialog({
  user,
  onSaved,
}: {
  user: AdminUserRow;
  onSaved: () => void;
}) {
  const [open, setOpen] = React.useState(false);
  const [selected, setSelected] = React.useState<AdminRole[]>(user.adminRoles);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (selected.length === 0) {
      setError("Select at least one role.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/admin/admin-users/${user.id}/roles`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ adminRoles: selected }),
      });
      if (!res.ok) {
        const data: unknown = await res.json().catch(() => ({}));
        throw new Error(extractApiError(data, "Failed to update roles"));
      }
      setOpen(false);
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setSelected(user.adminRoles);
      }}
    >
      <Dialog.Trigger asChild>
        <button
          type="button"
          className="inline-flex items-center gap-1 rounded-full border border-line-2 bg-surface-2 px-3 py-1 text-[12px] font-medium text-ink-2 hover:bg-surface hover:text-ink"
        >
          <Pencil className="size-3" />
          Edit roles
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[240] bg-leaf-950/55 backdrop-blur-xs" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-[240] max-h-[90vh] w-[min(480px,94vw)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-lg border border-line bg-surface p-6 shadow-modal">
          <div className="mb-4 flex items-start justify-between">
            <div>
              <Dialog.Title className="font-serif text-[1.1rem] font-semibold text-ink">
                Edit admin roles
              </Dialog.Title>
              <Dialog.Description className="mt-0.5 text-[13px] text-mut">
                {user.email}
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <button className="ml-4 rounded-md p-1 text-mut hover:text-ink" aria-label="Close">
                <X className="size-4" />
              </button>
            </Dialog.Close>
          </div>
          <form onSubmit={handleSave} className="space-y-4">
            <RoleCheckboxes selected={selected} onChange={setSelected} />
            {error && (
              <p className="rounded-md bg-blush px-3 py-2 text-[12.5px] text-blush-d">{error}</p>
            )}
            <div className="flex justify-end gap-2">
              <Dialog.Close asChild>
                <button
                  type="button"
                  className="rounded-full border border-line-2 bg-surface-2 px-4 py-2 text-[13px] font-medium text-ink-2 hover:bg-surface hover:text-ink"
                >
                  Cancel
                </button>
              </Dialog.Close>
              <button
                type="submit"
                disabled={loading || selected.length === 0}
                className="rounded-full bg-leaf-900 px-4 py-2 text-[13px] font-medium text-cream hover:bg-leaf-800 disabled:opacity-50"
              >
                {loading ? "Saving…" : "Save roles"}
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function InviteAdminDialog({ onInvited }: { onInvited: () => void }) {
  const [open, setOpen] = React.useState(false);
  const [email, setEmail] = React.useState("");
  const [roles, setRoles] = React.useState<AdminRole[]>(["support"]);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [createdUrl, setCreatedUrl] = React.useState<string | null>(null);
  const [deliveryNote, setDeliveryNote] = React.useState<string | null>(null);
  const [copied, setCopied] = React.useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = email.trim().toLowerCase();
    if (!isGmailAddress(trimmed)) {
      setError("Admin invitations can only be sent to @gmail.com or @googlemail.com addresses.");
      return;
    }
    if (roles.length === 0) {
      setError("Select at least one admin role.");
      return;
    }
    setLoading(true);
    setError(null);
    setCreatedUrl(null);
    try {
      const res = await fetch("/api/v1/admin/admin-invitations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: trimmed, adminRoles: roles }),
      });
      const json: unknown = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(extractApiError(json, "Failed to send invitation"));
      }
      const dataObj =
        typeof json === "object" && json !== null && "data" in json && typeof json.data === "object" && json.data !== null
          ? (json.data as { url?: string; emailSent?: boolean; inAppSent?: boolean })
          : {};
      setCreatedUrl(dataObj.url ?? null);
      const channels = [
        dataObj.emailSent ? "email" : null,
        dataObj.inAppSent ? "in-app notification" : null,
      ].filter(Boolean);
      setDeliveryNote(
        channels.length > 0
          ? `Invitation delivered via ${channels.join(" & ")}.`
          : "Invitation created. Share the link below with the invitee.",
      );
      setEmail("");
      onInvited();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  async function copyUrl() {
    if (!createdUrl) return;
    await navigator.clipboard.writeText(createdUrl).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) {
          setCreatedUrl(null);
          setDeliveryNote(null);
          setError(null);
        }
      }}
    >
      <Dialog.Trigger asChild>
        <button
          type="button"
          className="inline-flex items-center gap-1.5 rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-4 py-2 text-[13px] font-semibold text-gold-ink shadow-gold hover:brightness-105"
        >
          <MailPlus className="size-3.5" />
          Invite admin (Gmail)
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[240] bg-leaf-950/55 backdrop-blur-xs" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-[240] max-h-[90vh] w-[min(480px,94vw)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-lg border border-line bg-surface p-6 shadow-modal">
          <div className="mb-4 flex items-start justify-between">
            <div>
              <Dialog.Title className="font-serif text-[1.1rem] font-semibold text-ink">
                Invite admin by Gmail
              </Dialog.Title>
              <Dialog.Description className="mt-0.5 text-[13px] text-mut">
                Only @gmail.com accounts signed in with Google can accept admin invitations.
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <button className="ml-4 rounded-md p-1 text-mut hover:text-ink" aria-label="Close">
                <X className="size-4" />
              </button>
            </Dialog.Close>
          </div>

          {createdUrl ? (
            <div className="space-y-4">
              <p className="rounded-md bg-mint px-3 py-2 text-[12.5px] font-medium text-mint-d">
                {deliveryNote}
              </p>
              <div className="flex items-center gap-2 rounded-md border border-line bg-surface-2 p-2.5">
                <span className="flex-1 truncate text-[12px] text-ink-2">{createdUrl}</span>
                <button
                  type="button"
                  onClick={copyUrl}
                  className="inline-flex shrink-0 items-center gap-1 rounded-full border border-line-2 bg-surface px-2.5 py-1 text-[12px] font-medium text-ink"
                >
                  {copied ? <Check className="size-3 text-leaf-600" /> : <Copy className="size-3" />}
                  {copied ? "Copied" : "Copy"}
                </button>
              </div>
              <div className="flex justify-end">
                <Dialog.Close asChild>
                  <button
                    type="button"
                    className="rounded-full bg-leaf-900 px-4 py-2 text-[13px] font-medium text-cream"
                  >
                    Done
                  </button>
                </Dialog.Close>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-[12.5px] font-semibold text-ink-2">
                  Gmail address
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="colleague@gmail.com"
                  className="w-full rounded-md border border-line-2 bg-surface-2 px-3 py-2 text-[13.5px] text-ink focus:border-gold-500 focus:bg-surface focus:outline-none"
                />
              </div>
              <div>
                <p className="mb-1.5 text-[12.5px] font-semibold text-ink-2">Roles</p>
                <RoleCheckboxes selected={roles} onChange={setRoles} />
              </div>
              {error && (
                <p className="rounded-md bg-blush px-3 py-2 text-[12.5px] text-blush-d">{error}</p>
              )}
              <div className="flex justify-end gap-2">
                <Dialog.Close asChild>
                  <button
                    type="button"
                    className="rounded-full border border-line-2 bg-surface-2 px-4 py-2 text-[13px] font-medium text-ink-2 hover:bg-surface hover:text-ink"
                  >
                    Cancel
                  </button>
                </Dialog.Close>
                <button
                  type="submit"
                  disabled={loading || !email.trim() || roles.length === 0}
                  className="rounded-full bg-leaf-900 px-4 py-2 text-[13px] font-medium text-cream hover:bg-leaf-800 disabled:opacity-50"
                >
                  {loading ? "Sending…" : "Send invitation"}
                </button>
              </div>
            </form>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function PromoteForm({ onPromoted }: { onPromoted: () => void }) {
  const [open, setOpen] = React.useState(false);
  const [email, setEmail] = React.useState("");
  const [roles, setRoles] = React.useState<AdminRole[]>(["support"]);
  const [confirmText, setConfirmText] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [done, setDone] = React.useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim() || confirmText !== "PROMOTE" || roles.length === 0) return;
    setLoading(true);
    setError(null);
    setDone(false);
    try {
      const res = await fetch("/api/v1/admin/admin-users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), adminRoles: roles }),
      });
      if (!res.ok) {
        const data: unknown = await res.json().catch(() => ({}));
        throw new Error(extractApiError(data, "Request failed"));
      }
      setEmail("");
      setConfirmText("");
      setOpen(false);
      setDone(true);
      onPromoted();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <Dialog.Root open={open} onOpenChange={setOpen}>
        <Dialog.Trigger asChild>
          <button
            type="button"
            className="inline-flex items-center gap-1.5 rounded-full bg-leaf-900 px-4 py-2 text-[13px] font-medium text-cream hover:bg-leaf-800"
          >
            <UserPlus className="size-3.5" />
            Promote existing user
          </button>
        </Dialog.Trigger>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-[240] bg-leaf-950/55 backdrop-blur-xs" />
          <Dialog.Content className="fixed left-1/2 top-1/2 z-[240] max-h-[90vh] w-[min(480px,94vw)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-lg border border-line bg-surface p-6 shadow-modal">
            <div className="mb-4 flex items-start justify-between">
              <div>
                <Dialog.Title className="font-serif text-[1.1rem] font-semibold text-ink">
                  Promote existing user to admin
                </Dialog.Title>
                <Dialog.Description className="mt-0.5 text-[13px] text-mut">
                  Grant admin roles to an already-registered Servyn account.
                </Dialog.Description>
              </div>
              <Dialog.Close asChild>
                <button className="ml-4 rounded-md p-1 text-mut hover:text-ink" aria-label="Close">
                  <X className="size-4" />
                </button>
              </Dialog.Close>
            </div>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-[12.5px] font-semibold text-ink-2">
                  User email
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="user@gmail.com"
                  className="w-full rounded-md border border-line-2 bg-surface-2 px-3 py-2 text-[13.5px] text-ink focus:border-gold-500 focus:bg-surface focus:outline-none"
                />
              </div>
              <div>
                <p className="mb-1.5 text-[12.5px] font-semibold text-ink-2">Roles</p>
                <RoleCheckboxes selected={roles} onChange={setRoles} />
              </div>
              <div>
                <label className="mb-1.5 block text-[12.5px] font-semibold text-ink-2">
                  Type <strong>PROMOTE</strong> to confirm
                </label>
                <input
                  type="text"
                  required
                  value={confirmText}
                  onChange={(e) => setConfirmText(e.target.value)}
                  placeholder="PROMOTE"
                  className="w-full rounded-md border border-line-2 bg-surface-2 px-3 py-2 text-[13.5px] text-ink focus:border-gold-500 focus:bg-surface focus:outline-none"
                />
              </div>
              {error && (
                <p className="rounded-md bg-blush px-3 py-2 text-[12.5px] text-blush-d">{error}</p>
              )}
              <div className="flex justify-end gap-2">
                <Dialog.Close asChild>
                  <button
                    type="button"
                    className="rounded-full border border-line-2 bg-surface-2 px-4 py-2 text-[13px] font-medium text-ink-2 hover:bg-surface hover:text-ink"
                  >
                    Cancel
                  </button>
                </Dialog.Close>
                <button
                  type="submit"
                  disabled={loading || !email.trim() || confirmText !== "PROMOTE" || roles.length === 0}
                  className="rounded-full bg-leaf-900 px-4 py-2 text-[13px] font-medium text-cream hover:bg-leaf-800 disabled:opacity-50"
                >
                  {loading ? "Promoting…" : "Confirm promote"}
                </button>
              </div>
            </form>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
      {done && (
        <span className="text-[12.5px] font-medium text-mint-d">User promoted to admin.</span>
      )}
    </div>
  );
}

export function AdminUsersListClient({ users, invitations, currentUserId }: Props) {
  const router = useRouter();
  const [copiedId, setCopiedId] = React.useState<string | null>(null);

  async function revokeUser(userId: string) {
    const res = await fetch(`/api/v1/admin/admin-users/${userId}/revoke`, {
      method: "POST",
    });
    if (!res.ok) {
      const data: unknown = await res.json().catch(() => ({}));
      throw new Error(extractApiError(data, "Request failed"));
    }
    router.refresh();
  }

  async function revokeInvite(inviteId: string) {
    const res = await fetch(`/api/v1/admin/admin-invitations/${inviteId}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      const data: unknown = await res.json().catch(() => ({}));
      throw new Error(extractApiError(data, "Failed to revoke invitation"));
    }
    router.refresh();
  }

  const activeSuperAdminCount = users.filter(
    (u) => u.status === "active" && u.adminRoles.includes("super_admin"),
  ).length;

  return (
    <div className="space-y-8">
      {/* Action bar */}
      <div className="flex flex-wrap items-center gap-3">
        <InviteAdminDialog onInvited={() => router.refresh()} />
        <PromoteForm onPromoted={() => router.refresh()} />
      </div>

      {/* Active admin table */}
      {users.length === 0 ? (
        <div className="rounded-lg border border-dashed border-line bg-surface py-16 text-center shadow-soft">
          <p className="font-serif text-[1.1rem] font-semibold text-ink">No admin users</p>
          <p className="mt-1 text-[13.5px] text-mut">
            Invite an admin by Gmail or promote an existing user above.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-line bg-surface shadow-soft">
          <table className="w-full text-[13.5px]">
            <thead>
              <tr className="bg-leaf-900">
                {["Email", "Roles", "Status", "Security", "Promoted by", "Joined", "Actions"].map((h) => (
                  <th
                    key={h}
                    className="px-4 py-3 text-left text-[11px] font-bold uppercase tracking-[0.08em] text-gold-300"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {users.map((u, i) => {
                const isLastSuper =
                  u.adminRoles.includes("super_admin") && activeSuperAdminCount <= 1;
                return (
                  <tr
                    key={u.id}
                    className={`border-b border-line last:border-0 ${i % 2 === 1 ? "bg-surface-2" : "bg-surface"}`}
                  >
                    <td className="px-4 py-2.5 font-medium text-ink">{u.email}</td>
                    <td className="px-4 py-2.5">
                      <div className="flex flex-wrap gap-1.5">
                        {u.adminRoles.length === 0 ? (
                          <span className="text-[12px] italic text-mut">None</span>
                        ) : (
                          u.adminRoles.map((r) => {
                            const meta = ADMIN_ROLE_META[r];
                            return (
                              <span
                                key={r}
                                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${meta?.pillClass ?? "bg-surface-2 text-ink-2"}`}
                              >
                                {meta?.label ?? r}
                              </span>
                            );
                          })
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-2.5">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold capitalize ${u.status === "active" ? "bg-mint text-mint-d" : "bg-blush text-blush-d"}`}
                      >
                        {u.status}
                      </span>
                    </td>
                    <td className="px-4 py-2.5">
                      <span className="rounded-full bg-leaf-50 px-2.5 py-0.5 text-[11px] font-semibold text-leaf-700">
                        Google OAuth
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-ink-2">
                      {u.promotedBy ?? <span className="text-mut">—</span>}
                    </td>
                    <td className="px-4 py-2.5 text-mut tabular-nums">
                      {new Date(u.joinedAt).toLocaleDateString("en-GB", {
                        timeZone: "Europe/London",
                      })}
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <EditRolesDialog user={u} onSaved={() => router.refresh()} />
                        {u.id === currentUserId || isLastSuper ? (
                          <button
                            type="button"
                            disabled
                            title={
                              u.id === currentUserId
                                ? "You cannot revoke your own admin role"
                                : "Cannot revoke the last Super Admin"
                            }
                            className="cursor-not-allowed rounded-full bg-blush px-3 py-1 text-[12px] font-medium text-blush-d opacity-40"
                          >
                            Revoke
                          </button>
                        ) : (
                          <ConfirmDialog
                            trigger={
                              <button className="rounded-full bg-blush px-3 py-1 text-[12px] font-medium text-blush-d hover:opacity-90">
                                Revoke
                              </button>
                            }
                            title="Revoke admin access"
                            description={`This will remove all admin roles for ${u.email}. They will lose admin access immediately.`}
                            confirmLabel="Revoke"
                            confirmClass="bg-blush text-blush-d hover:opacity-90"
                            onConfirm={() => revokeUser(u.id)}
                          />
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Admin invitations table */}
      {invitations.length > 0 && (
        <section>
          <h2 className="mb-3 font-serif text-[1.1rem] font-semibold text-ink">
            Gmail admin invitations
          </h2>
          <div className="overflow-x-auto rounded-lg border border-line bg-surface shadow-soft">
            <table className="w-full text-[13.5px]">
              <thead>
                <tr className="bg-leaf-900">
                  {["Gmail", "Roles", "Status", "Expires", "Actions"].map((h) => (
                    <th
                      key={h}
                      className="px-4 py-3 text-left text-[11px] font-bold uppercase tracking-[0.08em] text-gold-300"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {invitations.map((inv, i) => (
                  <tr
                    key={inv.id}
                    className={`border-b border-line last:border-0 ${i % 2 === 1 ? "bg-surface-2" : "bg-surface"}`}
                  >
                    <td className="px-4 py-2.5 font-medium text-ink">{inv.email}</td>
                    <td className="px-4 py-2.5">
                      <div className="flex flex-wrap gap-1.5">
                        {inv.adminRoles.map((r) => {
                          const meta = ADMIN_ROLE_META[r];
                          return (
                            <span
                              key={r}
                              className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${meta?.pillClass ?? "bg-surface-2 text-ink-2"}`}
                            >
                              {meta?.label ?? r}
                            </span>
                          );
                        })}
                      </div>
                    </td>
                    <td className="px-4 py-2.5">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold capitalize ${INVITE_STATUS_PILL[inv.status]}`}
                      >
                        {inv.status}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-mut tabular-nums">
                      {new Date(inv.expiresAt).toLocaleDateString("en-GB", {
                        timeZone: "Europe/London",
                      })}
                    </td>
                    <td className="px-4 py-2.5">
                      {inv.status === "pending" ? (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              void navigator.clipboard.writeText(inv.url).catch(() => {});
                              setCopiedId(inv.id);
                              setTimeout(() => setCopiedId(null), 2000);
                            }}
                            className="inline-flex items-center gap-1 rounded-full border border-line-2 bg-surface-2 px-2.5 py-1 text-[12px] font-medium text-ink-2 hover:bg-surface"
                          >
                            {copiedId === inv.id ? (
                              <>
                                <Check className="size-3 text-leaf-600" />
                                Copied
                              </>
                            ) : (
                              <>
                                <Copy className="size-3" />
                                Copy link
                              </>
                            )}
                          </button>
                          <ConfirmDialog
                            trigger={
                              <button className="rounded-full bg-blush px-3 py-1 text-[12px] font-medium text-blush-d hover:opacity-90">
                                Revoke
                              </button>
                            }
                            title="Revoke admin invitation"
                            description={`Invalidate the pending invitation for ${inv.email}.`}
                            confirmLabel="Revoke"
                            confirmClass="bg-blush text-blush-d hover:opacity-90"
                            onConfirm={() => revokeInvite(inv.id)}
                          />
                        </div>
                      ) : (
                        <span className="text-[12px] text-mut">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
