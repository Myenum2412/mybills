"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye } from "lucide-react";

import { useApp } from "@/components/AppProvider";
import { useAuth } from "@/components/AuthProvider";
import { IconAlert, IconPencil, IconPlus, IconTrash, IconX } from "@/components/Icons";
import {
  downloadTableCsv,
  isInteractiveRowClick,
  TableBulkBar,
} from "@/components/TableBulkBar";
import Stats07 from "@/components/stats-07";
import { UserDialog } from "@/components/UserDialog";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { api, ApiError, getErrorMessage } from "@/lib/api";
import { initials, roleLabel } from "@/lib/format";
import type { OrgMember } from "@/lib/types";

type DialogState =
  | { mode: "create" }
  | { mode: "edit"; user: OrgMember }
  | null;

interface Loaded {
  key: string;
  users?: OrgMember[];
  error?: string;
}

function formatJoined(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export default function UsersPage() {
  const router = useRouter();
  const { auth, refreshAuth, canManageUsers } = useAuth();
  const { version, refresh, notify } = useApp();

  const activeOrg =
    auth?.organizations.find((org) => org.id === auth.activeOrgId) ??
    auth?.organizations[0] ??
    null;
  const activeOrgId = activeOrg?.id ?? 0;
  const canManage = canManageUsers;

  const [reloadKey, setReloadKey] = useState(0);
  const key = `${activeOrgId}:${version}:${reloadKey}`;
  const [state, setState] = useState<Loaded>({ key: "" });

  const [dialog, setDialog] = useState<DialogState>(null);
  const [removing, setRemoving] = useState<OrgMember | null>(null);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(() => new Set());

  useEffect(() => {
    if (!activeOrgId) return;
    let cancelled = false;
    api.users
      .list()
      .then((data) => {
        if (!cancelled) setState({ key, users: data.users });
      })
      .catch((error) => {
        if (cancelled) return;
        if (error instanceof ApiError && error.status === 401) return;
        setState({ key, error: getErrorMessage(error) });
      });
    return () => {
      cancelled = true;
    };
  }, [key, activeOrgId]);

  if (!auth || !activeOrg) return null;

  const orgName = activeOrg.name;
  const loading = state.key !== key;
  const users = state.users;
  const error = state.error;
  const selectedUsers = (users ?? []).filter((u) => selectedIds.has(u.id));
  const allSelected =
    Boolean(users && users.length > 0) &&
    selectedUsers.length === (users?.length ?? 0);
  const someSelected = selectedUsers.length > 0 && !allSelected;

  function toggleAll(checked: boolean) {
    setSelectedIds(
      checked && users ? new Set(users.map((u) => u.id)) : new Set(),
    );
  }

  function toggleRow(id: number, checked: boolean) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  function handleBulkExport() {
    downloadTableCsv(
      "users-selected.csv",
      ["Name", "Email", "Role", "Joined"],
      selectedUsers.map((u) => [
        u.name,
        u.email,
        roleLabel(u.role),
        formatJoined(u.joinedAt),
      ]),
    );
    notify(
      `Exported ${selectedUsers.length} user${selectedUsers.length === 1 ? "" : "s"}`,
    );
  }

  function handleSaved(message: string) {
    setDialog(null);
    notify(message);
    refresh();
    void refreshAuth();
  }

  function askRemove(member: OrgMember) {
    setRemoveError(null);
    setRemoving(member);
  }

  async function confirmRemove() {
    if (!removing || deleteBusy) return;
    setDeleteBusy(true);
    setRemoveError(null);
    try {
      await api.users.remove(removing.id);
      const removedName = removing.name;
      setRemoving(null);
      notify(`Removed ${removedName} from ${orgName}`);
      refresh();
      void refreshAuth();
    } catch (error) {
      setRemoveError(getErrorMessage(error));
    } finally {
      setDeleteBusy(false);
    }
  }

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <p className="eyebrow">Workspace</p>
          <h1>Users</h1>
          <p className="page-sub">
            People with access to {activeOrg.name}.{" "}
            {canManage
              ? "Add teammates, change roles, or reset passwords."
              : "Only owners and admins can add or change users."}
          </p>
        </div>
        <div className="page-actions">
          {canManage && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setDialog({ mode: "create" })}
            >
              <IconPlus width={17} height={17} />
              New user
            </button>
          )}
        </div>
      </header>

      {!loading && !error && users && (
        <Stats07
          ariaLabel="User role breakdown"
          items={(() => {
            const owners = users.filter((u) => u.role === "owner").length;
            const admins = users.filter((u) => u.role === "admin").length;
            const members = users.filter((u) => u.role === "member").length;
            const pct = (count: number) =>
              users.length > 0 ? (count / users.length) * 100 : 0;
            return [
              {
                name: "Total users",
                percent: users.length > 0 ? 100 : 0,
                value: String(users.length),
                detail: `${activeOrg.name}`,
                fill: "var(--chart-1)",
              },
              {
                name: "Owners",
                percent: pct(owners),
                value: String(owners),
                detail: `${owners} of ${users.length}`,
                fill: "var(--chart-2)",
              },
              {
                name: "Admins",
                percent: pct(admins),
                value: String(admins),
                detail: `${admins} of ${users.length}`,
                fill: "var(--chart-3)",
              },
              {
                name: "Members",
                percent: pct(members),
                value: String(members),
                detail: `${members} of ${users.length}`,
                fill: "var(--chart-4)",
              },
            ];
          })()}
        />
      )}

      {loading && (
        <div
          className="card table-card"
          aria-busy="true"
          aria-label="Loading users"
        >
          <div className="users-loading">
            {[0, 1, 2].map((row) => (
              <div key={row} className="users-loading-row">
                <div className="skeleton h-9 w-9 rounded-full" />
                <div className="flex flex-1 flex-col gap-2">
                  <div className="skeleton h-3.5 w-40 rounded-md" />
                  <div className="skeleton h-3 w-56 max-w-[70%] rounded-md" />
                </div>
                <div className="skeleton h-6 w-16 rounded-full" />
              </div>
            ))}
          </div>
        </div>
      )}

      {!loading && error && (
        <div className="card error-card" role="alert">
          <div className="empty-icon error">
            <IconAlert width={22} height={22} />
          </div>
          <h3>Couldn&apos;t load users</h3>
          <p>{error}</p>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setReloadKey((value) => value + 1)}
          >
            Try again
          </button>
        </div>
      )}

      {!loading && !error && users && (
        <div className="card table-card flex flex-1 flex-col">
          {users.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon">
                <IconPlus width={22} height={22} />
              </div>
              <h3>No users yet</h3>
              <p>Add the first person to {activeOrg.name}.</p>
            </div>
          ) : (
            <>
              <TableBulkBar
                count={selectedUsers.length}
                onClear={() => setSelectedIds(new Set())}
                onExport={handleBulkExport}
              />
              <table className="users-table">
                <thead>
                  <tr>
                    <th className="w-10 pl-4">
                      <Checkbox
                        checked={
                          allSelected
                            ? true
                            : someSelected
                              ? "indeterminate"
                              : false
                        }
                        onCheckedChange={(checked) =>
                          toggleAll(checked === true)
                        }
                        aria-label="Select all users"
                      />
                    </th>
                    <th>User</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Joined</th>
                  <th>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {users.map((member) => {
                  const canEdit =
                    canManage &&
                    (member.role !== "owner" || member.isSelf);
                  const canRemove =
                    canManage && member.role !== "owner" && !member.isSelf;
                  return (
                    <tr
                      key={member.id}
                      data-state={selectedIds.has(member.id) ? "selected" : undefined}
                      onClick={(event) => {
                        if (isInteractiveRowClick(event.target)) return;
                        router.push(`/users/view?id=${member.id}`);
                      }}
                      className="cursor-pointer data-[state=selected]:bg-muted/35"
                    >
                      <td
                        className="w-10 pl-4"
                        onClick={(event) => event.stopPropagation()}
                      >
                        <Checkbox
                          checked={selectedIds.has(member.id)}
                          onCheckedChange={(checked) =>
                            toggleRow(member.id, checked === true)
                          }
                          aria-label={`Select ${member.name}`}
                        />
                      </td>
                      <td data-label="User">
                        <div className="user-identity">
                          <span className="user-avatar" aria-hidden="true">
                            {initials(member.name)}
                          </span>
                          <div className="bill-cell">
                            <span className="user-name-line">
                              <Link
                                href={`/users/view?id=${member.id}`}
                                className="bill-title hover:text-primary hover:underline"
                              >
                                {member.name}
                              </Link>
                              {member.isSelf && (
                                <span className="self-pill">You</span>
                              )}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td data-label="Email">
                        <span className="user-email">{member.email}</span>
                      </td>
                      <td data-label="Role">
                        <span className={`role-badge role-${member.role}`}>
                          {roleLabel(member.role)}
                        </span>
                      </td>
                      <td data-label="Joined">
                        <span className="user-joined">
                          {formatJoined(member.joinedAt)}
                        </span>
                      </td>
                      <td className="row-actions">
                        <Link
                          href={`/users/view?id=${member.id}`}
                          className="icon-btn row-btn"
                          aria-label={`View ${member.name}`}
                          title="View user"
                        >
                          <Eye className="size-4" aria-hidden="true" />
                        </Link>
                        {canEdit && (
                          <button
                            type="button"
                            className="icon-btn row-btn"
                            onClick={() =>
                              setDialog({ mode: "edit", user: member })
                            }
                            aria-label={`Edit ${member.name}`}
                            title="Edit user"
                          >
                            <IconPencil width={16} height={16} />
                          </button>
                        )}
                        {canRemove && (
                          <button
                            type="button"
                            className="icon-btn row-btn danger"
                            onClick={() => askRemove(member)}
                            aria-label={`Remove ${member.name}`}
                            title="Remove from organization"
                          >
                            <IconTrash width={16} height={16} />
                          </button>
                        )}
                        {!canEdit && !canRemove && (
                          <span className="user-joined">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            </>
          )}
        </div>
      )}

      {dialog && (
        <UserDialog
          key={
            dialog.mode === "edit" ? `edit-${dialog.user.id}` : "create-user"
          }
          user={dialog.mode === "edit" ? dialog.user : null}
          orgName={orgName}
          onOpenChange={(open) => {
            if (!open) setDialog(null);
          }}
          onSaved={handleSaved}
        />
      )}

      <Dialog
        open={removing !== null}
        onOpenChange={(next) => {
          if (!next && !deleteBusy) setRemoving(null);
        }}
      >
        <DialogContent
          showCloseButton={false}
          className="max-h-[calc(100svh-2rem)] gap-0 overflow-y-auto rounded-[22px] border border-white/60 bg-popover p-0 shadow-[var(--shadow-pop)] sm:max-w-md"
        >
          {removing && (
            <div className="p-6 sm:p-7">
              <div className="mb-4 flex items-start justify-between gap-4">
                <div>
                  <p className="eyebrow">Remove access</p>
                  <DialogTitle
                    className="text-[28px] font-normal leading-[1.08] tracking-normal"
                    style={{ fontFamily: "var(--font-display)" }}
                  >
                    Remove {removing.name}?
                  </DialogTitle>
                </div>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => setRemoving(null)}
                  aria-label="Close dialog"
                  disabled={deleteBusy}
                >
                  <IconX width={18} height={18} />
                </button>
              </div>
              <DialogDescription className="text-sm leading-relaxed text-muted-foreground">
                They&apos;ll lose access to{" "}
                <strong className="font-semibold text-foreground">
                  {activeOrg.name}
                </strong>
                . If they don&apos;t belong to any other organization, their
                account is deleted. This can&apos;t be undone.
              </DialogDescription>
              {removeError && (
                <div className="form-error-banner mt-4" role="alert">
                  {removeError}
                </div>
              )}
              <div className="modal-actions mt-5">
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setRemoving(null)}
                  disabled={deleteBusy}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn btn-danger"
                  onClick={() => void confirmRemove()}
                  disabled={deleteBusy}
                >
                  {deleteBusy ? "Removing…" : "Remove user"}
                </button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
