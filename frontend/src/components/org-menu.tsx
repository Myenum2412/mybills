"use client";

import { useState, type FormEvent } from "react";
import { Building2Icon, CheckIcon, ChevronsUpDownIcon, PlusIcon } from "lucide-react";

import { useApp } from "@/components/AppProvider";
import { useAuth } from "@/components/AuthProvider";
import { IconX } from "@/components/Icons";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { ApiError, getErrorMessage } from "@/lib/api";
import { initials, roleLabel } from "@/lib/format";
import type { Organization } from "@/lib/types";

function memberCountLabel(count: number): string {
  return `${count} ${count === 1 ? "member" : "members"}`;
}

export function OrgMenu() {
  const { auth, switchOrg, createOrg } = useAuth();
  const { refresh, notify } = useApp();
  const { isMobile } = useSidebar();

  const [switchingId, setSwitchingId] = useState<number | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  if (!auth) return null;

  const { organizations, activeOrgId } = auth;
  const activeOrg =
    organizations.find((org) => org.id === activeOrgId) ?? organizations[0];
  if (!activeOrg) return null;

  async function handleSwitch(org: Organization) {
    if (org.id === activeOrgId || switchingId !== null) return;
    setSwitchingId(org.id);
    try {
      await switchOrg(org.id);
      refresh();
      notify(`Switched to ${org.name}`);
    } catch (error) {
      notify(getErrorMessage(error), "error");
    } finally {
      setSwitchingId(null);
    }
  }

  function openCreateDialog() {
    setName("");
    setFieldError(null);
    setFormError(null);
    setSaving(false);
    setCreateOpen(true);
  }

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const trimmed = name.trim();
    if (!trimmed) {
      setFieldError("Give your organization a name");
      setFormError(null);
      return;
    }

    setSaving(true);
    setFieldError(null);
    setFormError(null);
    try {
      const payload = await createOrg(trimmed);
      const created =
        payload.organizations.find((org) => org.id === payload.activeOrgId) ??
        null;
      setCreateOpen(false);
      refresh();
      notify(`Created ${created?.name ?? trimmed}`);
    } catch (error) {
      if (error instanceof ApiError && error.field === "name") {
        setFieldError(error.message);
      } else {
        setFormError(getErrorMessage(error));
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <SidebarMenu>
        <SidebarMenuItem>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <SidebarMenuButton
                size="lg"
                className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
                aria-label={`Organization: ${activeOrg.name}. Switch or create organization`}
              >
                <div className="flex aspect-square size-8 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
                  <Building2Icon className="size-4" />
                </div>
                <div className="grid flex-1 text-left text-sm leading-tight">
                  <span className="truncate font-medium">{activeOrg.name}</span>
                  <span className="truncate text-xs opacity-70">
                    {roleLabel(activeOrg.role)} ·{" "}
                    {memberCountLabel(activeOrg.memberCount)}
                  </span>
                </div>
                <ChevronsUpDownIcon className="ml-auto size-4" />
              </SidebarMenuButton>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              className="w-72"
              align="start"
              side={isMobile ? "bottom" : "right"}
              sideOffset={6}
            >
              <DropdownMenuLabel className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
                Organizations
              </DropdownMenuLabel>
              {organizations.map((org) => (
                <DropdownMenuItem
                  key={org.id}
                  onSelect={() => void handleSwitch(org)}
                  disabled={switchingId !== null}
                  className="gap-2 p-2"
                >
                  <div className="flex size-7 shrink-0 items-center justify-center rounded-md border border-border bg-background text-[11px] font-semibold text-foreground">
                    {initials(org.name)}
                  </div>
                  <div className="grid min-w-0 flex-1 leading-tight">
                    <span className="truncate font-medium text-foreground">
                      {org.name}
                    </span>
                    <span className="truncate text-[11px] text-muted-foreground">
                      {switchingId === org.id
                        ? "Switching…"
                        : `${roleLabel(org.role)} · ${memberCountLabel(org.memberCount)}`}
                    </span>
                  </div>
                  {org.id === activeOrg.id && (
                    <CheckIcon className="ml-auto size-4 shrink-0 text-primary" />
                  )}
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="gap-2 p-2"
                onSelect={openCreateDialog}
              >
                <div className="flex size-7 items-center justify-center rounded-md border border-border bg-transparent">
                  <PlusIcon className="size-4" />
                </div>
                <span className="font-medium">Create organization</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </SidebarMenuItem>
      </SidebarMenu>

      <Dialog
        open={createOpen}
        onOpenChange={(next) => {
          if (saving) return;
          setCreateOpen(next);
        }}
      >
        <DialogContent
          showCloseButton={false}
          className="max-h-[calc(100svh-2rem)] gap-0 overflow-y-auto rounded-[22px] border border-white/60 bg-popover p-0 shadow-[var(--shadow-pop)] sm:max-w-md"
        >
          <div className="p-6 sm:p-7">
            <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                <p className="eyebrow">Workspace</p>
                <DialogTitle
                  className="text-[30px] font-normal leading-[1.05] tracking-normal"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  Create organization
                </DialogTitle>
                <DialogDescription className="mt-1.5 text-[13.5px] leading-snug">
                  Each organization has its own bills and members. You&apos;ll
                  be its owner.
                </DialogDescription>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setCreateOpen(false)}
                aria-label="Close dialog"
                disabled={saving}
              >
                <IconX width={18} height={18} />
              </button>
            </div>

            <form className="bill-form" onSubmit={handleCreate} noValidate>
              {formError && (
                <div className="form-error-banner" role="alert">
                  {formError}
                </div>
              )}
              <div className="field">
                <label htmlFor="org-name">Organization name</label>
                <input
                  id="org-name"
                  name="name"
                  type="text"
                  placeholder="e.g. Side Hustle"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  maxLength={80}
                  autoFocus
                  disabled={saving}
                  aria-invalid={Boolean(fieldError)}
                  aria-describedby={fieldError ? "org-name-error" : undefined}
                />
                {fieldError && (
                  <p className="field-error" id="org-name-error">
                    {fieldError}
                  </p>
                )}
              </div>
              <div className="modal-actions">
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setCreateOpen(false)}
                  disabled={saving}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={saving}
                >
                  {saving ? "Creating…" : "Create organization"}
                </button>
              </div>
            </form>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
