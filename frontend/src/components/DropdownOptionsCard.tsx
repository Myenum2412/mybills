"use client";

import * as React from "react";
import Link from "next/link";
import { ListChecksIcon, PlusIcon, RotateCcwIcon, XIcon } from "lucide-react";

import { useApp } from "@/components/AppProvider";
import { useAuth } from "@/components/AuthProvider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DROPDOWN_META,
  loadDropdownOptions,
  saveDropdownOptions,
  type DropdownKey,
  type DropdownOptionsMap,
} from "@/lib/dropdown-options";

function DropdownOptionsInner({ orgId }: { orgId: number }) {
  const { notify } = useApp();
  const { auth } = useAuth();
  const [options, setOptions] = React.useState<DropdownOptionsMap>(() =>
    loadDropdownOptions(orgId),
  );
  const [drafts, setDrafts] = React.useState<Partial<Record<DropdownKey, string>>>(
    {},
  );

  const roles = auth?.roles ?? [];

  function persist(next: DropdownOptionsMap, message: string) {
    setOptions(next);
    try {
      saveDropdownOptions(orgId, next);
      notify(message);
    } catch {
      notify("Couldn't save dropdown options in this browser", "error");
    }
  }

  function handleAdd(key: DropdownKey, label: string) {
    const raw = (drafts[key] ?? "").trim();
    if (!raw) return;
    if (options[key].some((item) => item.toLowerCase() === raw.toLowerCase())) {
      notify(`"${raw}" already exists in ${label}`, "error");
      return;
    }
    const next: DropdownOptionsMap = {
      ...options,
      [key]: [...options[key], raw],
    };
    setDrafts((prev) => ({ ...prev, [key]: "" }));
    persist(next, `Added "${raw}" to ${label}`);
  }

  function handleRemove(key: DropdownKey, item: string, label: string) {
    const next: DropdownOptionsMap = {
      ...options,
      [key]: options[key].filter((value) => value !== item),
    };
    persist(next, `Removed "${item}" from ${label}`);
  }

  function handleReset(key: DropdownKey, defaults: readonly string[], label: string) {
    const next: DropdownOptionsMap = {
      ...options,
      [key]: [...defaults],
    };
    persist(next, `Reset ${label} to defaults`);
  }

  return (
    <section
      className="card mt-4 p-5 sm:p-6"
      aria-label="Dropdown data management"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
        <div className="flex items-start gap-3.5">
          <span className="stat-icon tone-green">
            <ListChecksIcon className="size-[17px]" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 className="text-[15.5px] font-semibold text-foreground">
              Dropdown data
            </h2>
            <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
              View, add, remove, or reset all dropdown options used across forms
              in this organization.
            </p>
          </div>
        </div>
      </div>

      <div className="mt-5 grid gap-4 lg:grid-cols-2">
        {DROPDOWN_META.map((meta) => {
          const list = options[meta.key];
          return (
            <div
              key={meta.key}
              className="flex min-w-0 flex-col gap-3 rounded-lg border border-border bg-background/60 p-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-semibold text-foreground">
                      {meta.label}
                    </h3>
                    <Badge variant="outline" className="text-[11px] tabular-nums">
                      {list.length}
                    </Badge>
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Used in: {meta.usedIn}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={() =>
                    handleReset(meta.key, meta.defaults, meta.label)
                  }
                  title={`Reset ${meta.label}`}
                >
                  <RotateCcwIcon className="size-3" aria-hidden="true" />
                  Reset
                </Button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {list.length === 0 ? (
                  <span className="text-xs text-muted-foreground">
                    No options configured.
                  </span>
                ) : (
                  list.map((item) => (
                    <span
                      key={item}
                      className="inline-flex max-w-full items-center gap-1 rounded-md border border-border bg-card px-2 py-1 text-xs text-foreground"
                    >
                      <span className="truncate">{item}</span>
                      <button
                        type="button"
                        onClick={() => handleRemove(meta.key, item, meta.label)}
                        aria-label={`Remove ${item} from ${meta.label}`}
                        className="text-muted-foreground transition-colors hover:text-destructive"
                      >
                        <XIcon className="size-3" aria-hidden="true" />
                      </button>
                    </span>
                  ))
                )}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleAdd(meta.key, meta.label);
                }}
                className="mt-auto flex gap-2 pt-1"
              >
                <Input
                  type="text"
                  value={drafts[meta.key] ?? ""}
                  onChange={(e) =>
                    setDrafts((prev) => ({
                      ...prev,
                      [meta.key]: e.target.value,
                    }))
                  }
                  placeholder={`Add ${meta.label.toLowerCase()} option…`}
                  aria-label={`Add option to ${meta.label}`}
                  className="h-8 bg-card text-xs"
                />
                <Button type="submit" variant="outline" size="xs" className="h-8 shrink-0">
                  <PlusIcon className="size-3.5" aria-hidden="true" />
                  Add
                </Button>
              </form>
            </div>
          );
        })}

        {/* Configured backend User Roles summary */}
        <div className="flex min-w-0 flex-col gap-3 rounded-lg border border-border bg-background/60 p-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold text-foreground">
                  User Roles
                </h3>
                <Badge variant="outline" className="text-[11px] tabular-nums">
                  {roles.length}
                </Badge>
              </div>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Used in: Create / Edit User dialog (configured on backend)
              </p>
            </div>
            <Button type="button" variant="outline" size="xs" asChild>
              <Link href="/users">Manage</Link>
            </Button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {roles.map((r) => (
              <span
                key={r.slug}
                title={r.description}
                className="inline-flex items-center rounded-md border border-border bg-card px-2 py-1 text-xs text-foreground"
              >
                {r.label}
              </span>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

export function DropdownOptionsCard() {
  const { auth } = useAuth();
  const orgId = auth?.activeOrgId ?? auth?.organizations[0]?.id ?? 0;
  if (!auth || !orgId) return null;
  return <DropdownOptionsInner key={orgId} orgId={orgId} />;
}
