"use client";

import { useState, type FormEvent } from "react";

import { useAuth } from "@/components/AuthProvider";
import { IconX } from "@/components/Icons";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { api, ApiError, getErrorMessage } from "@/lib/api";
import { roleLabel } from "@/lib/format";
import type { OrgMember, UpdateUserInput } from "@/lib/types";

interface UserDialogProps {
  /** `null` creates a new user; a member edits that user. */
  user: OrgMember | null;
  orgName: string;
  onOpenChange: (open: boolean) => void;
  onSaved: (message: string) => void;
}

export function UserDialog({
  user,
  orgName,
  onOpenChange,
  onSaved,
}: UserDialogProps) {
  const { auth } = useAuth();
  const assignableRoles = (auth?.roles ?? []).filter((r) => r.slug !== "owner");
  const fallbackRoles = [
    { slug: "general_admin", label: "General Admin", description: "Broad administrative access.", canManageUsers: true, canManageRoles: true },
    { slug: "admin", label: "Admin", description: "Manage users and workspace.", canManageUsers: true, canManageRoles: false },
    { slug: "manager", label: "Manager", description: "Oversee operations and reports.", canManageUsers: false, canManageRoles: false },
    { slug: "staff", label: "Staff", description: "Day-to-day entry access.", canManageUsers: false, canManageRoles: false },
    { slug: "member", label: "Member", description: "Standard workspace access.", canManageUsers: false, canManageRoles: false },
  ];
  const roleOptions = assignableRoles.length > 0 ? assignableRoles : fallbackRoles;

  const editing = user !== null;
  const isOwner = user?.role === "owner";
  const roleLocked = editing && (isOwner || Boolean(user?.isSelf));

  const [name, setName] = useState(user?.name ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<string>(
    user && user.role !== "owner" ? user.role : "member",
  );
  const selectedRoleMeta = roleOptions.find((r) => r.slug === role);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;

    const trimmedName = name.trim();
    const trimmedEmail = email.trim().toLowerCase();
    const nextErrors: Record<string, string> = {};

    if (!trimmedName) nextErrors.name = "Enter a name";
    if (!editing) {
      if (!trimmedEmail) {
        nextErrors.email = "Enter an email address";
      } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
        nextErrors.email = "Enter a valid email address";
      }
      if (!password) {
        nextErrors.password = "Set a temporary password";
      } else if (password.length < 8) {
        nextErrors.password = "Use at least 8 characters";
      }
    } else if (password && password.length < 8) {
      nextErrors.password = "Use at least 8 characters";
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      setFormError(null);
      return;
    }

    setSaving(true);
    setErrors({});
    setFormError(null);

    try {
      if (user) {
        const input: UpdateUserInput = { name: trimmedName };
        if (!roleLocked) input.role = role;
        if (password) input.password = password;
        await api.users.update(user.id, input);
        onSaved("User updated");
      } else {
        await api.users.create({
          name: trimmedName,
          email: trimmedEmail,
          password,
          role,
        });
        onSaved("User created");
      }
    } catch (error) {
      if (error instanceof ApiError && error.field) {
        setErrors({ [error.field]: error.message });
      } else {
        setFormError(getErrorMessage(error));
      }
      setSaving(false);
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (saving) return;
        onOpenChange(next);
      }}
    >
      <DialogContent
        showCloseButton={false}
        className="max-h-[calc(100svh-2rem)] gap-0 overflow-y-auto rounded-[22px] border border-white/60 bg-popover p-0 shadow-[var(--shadow-pop)] sm:max-w-lg"
      >
        <div className="p-6 sm:p-7">
          <div className="mb-5 flex items-start justify-between gap-4">
            <div>
              <p className="eyebrow">{editing ? "Team member" : "New member"}</p>
              <DialogTitle
                className="text-[30px] font-normal leading-[1.05] tracking-normal"
                style={{ fontFamily: "var(--font-display)" }}
              >
                {editing ? "Edit user" : "Create user"}
              </DialogTitle>
              <DialogDescription className="mt-1.5 text-[13.5px] leading-snug">
                {editing
                  ? `Update ${user?.name}'s details and access to ${orgName}.`
                  : `Add someone to ${orgName}. They can sign in right away with the email and password you set.`}
              </DialogDescription>
            </div>
            <button
              type="button"
              className="icon-btn"
              onClick={() => onOpenChange(false)}
              aria-label="Close dialog"
              disabled={saving}
            >
              <IconX width={18} height={18} />
            </button>
          </div>

          <form className="bill-form" onSubmit={handleSubmit} noValidate>
            {formError && (
              <div className="form-error-banner" role="alert">
                {formError}
              </div>
            )}

            <div className="field">
              <label htmlFor="user-name">Name</label>
              <input
                id="user-name"
                name="name"
                type="text"
                placeholder="e.g. Alex Morgan"
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={100}
                autoFocus
                disabled={saving}
                aria-invalid={Boolean(errors.name)}
                aria-describedby={errors.name ? "user-name-error" : undefined}
              />
              {errors.name && (
                <p className="field-error" id="user-name-error">
                  {errors.name}
                </p>
              )}
            </div>

            <div className="field">
              <label htmlFor="user-email">Email</label>
              <input
                id="user-email"
                name="email"
                type="email"
                placeholder="alex@example.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                maxLength={254}
                autoComplete="off"
                disabled={saving || editing}
                aria-invalid={Boolean(errors.email)}
                aria-describedby={
                  errors.email
                    ? "user-email-error"
                    : editing
                      ? "user-email-hint"
                      : undefined
                }
              />
              {errors.email && (
                <p className="field-error" id="user-email-error">
                  {errors.email}
                </p>
              )}
              {editing && !errors.email && (
                <p className="field-hint" id="user-email-hint">
                  Email is used to sign in and can&apos;t be changed.
                </p>
              )}
            </div>

            <div className="field">
              <label htmlFor="user-password">
                {editing ? (
                  <>
                    New password{" "}
                    <span className="label-optional">optional</span>
                  </>
                ) : (
                  "Temporary password"
                )}
              </label>
              <input
                id="user-password"
                name="password"
                type="password"
                autoComplete="new-password"
                placeholder={
                  editing
                    ? "Leave blank to keep the current password"
                    : "At least 8 characters"
                }
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                maxLength={128}
                disabled={saving}
                aria-invalid={Boolean(errors.password)}
                aria-describedby={
                  errors.password ? "user-password-error" : undefined
                }
              />
              {errors.password && (
                <p className="field-error" id="user-password-error">
                  {errors.password}
                </p>
              )}
            </div>

            <div className="field">
              {isOwner ? (
                <>
                  <label>Role</label>
                  <div className="role-readonly">
                    <span className="role-badge role-owner">Owner</span>
                    <span className="field-hint">
                      The organization owner role can&apos;t be changed.
                    </span>
                  </div>
                </>
              ) : (
                <>
                  <label htmlFor="user-role">Role</label>
                  <select
                    id="user-role"
                    name="role"
                    value={role}
                    onChange={(event) => setRole(event.target.value)}
                    disabled={saving || Boolean(editing && user?.isSelf)}
                    aria-invalid={Boolean(errors.role)}
                    aria-describedby="user-role-hint"
                  >
                    {roleOptions.map((option) => (
                      <option key={option.slug} value={option.slug}>
                        {option.label || roleLabel(option.slug)}
                      </option>
                    ))}
                  </select>
                  {errors.role ? (
                    <p className="field-error">{errors.role}</p>
                  ) : null}
                  <p className="field-hint" id="user-role-hint">
                    {editing && user?.isSelf
                      ? "You can't change your own role."
                      : selectedRoleMeta?.description ||
                        "Configured organization role."}
                  </p>
                </>
              )}
            </div>

            <div className="modal-actions">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => onOpenChange(false)}
                disabled={saving}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={saving}
              >
                {saving
                  ? "Saving…"
                  : editing
                    ? "Save changes"
                    : "Create user"}
              </button>
            </div>
          </form>
        </div>
      </DialogContent>
    </Dialog>
  );
}
