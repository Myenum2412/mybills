"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Pencil } from "lucide-react";

import { useApp } from "@/components/AppProvider";
import { useAuth } from "@/components/AuthProvider";
import { UserDialog } from "@/components/UserDialog";
import {
  DetailItem,
  DetailSection,
  ViewRecordLayout,
} from "@/components/ViewRecordLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { api, getErrorMessage } from "@/lib/api";
import { roleLabel } from "@/lib/format";
import type { OrgMember } from "@/lib/types";

function UserViewInner() {
  const params = useSearchParams();
  const userId = Number(params.get("id") ?? 0);
  const { auth, canManageUsers, refreshAuth } = useAuth();
  const { version, refresh, notify } = useApp();

  const activeOrg =
    auth?.organizations.find((o) => o.id === auth.activeOrgId) ??
    auth?.organizations[0] ??
    null;

  const validId = Number.isFinite(userId) && userId > 0;
  const [member, setMember] = React.useState<OrgMember | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(validId);
  const [editing, setEditing] = React.useState(false);

  React.useEffect(() => {
    if (!validId) return;
    let cancelled = false;
    api.users
      .list()
      .then((res) => {
        if (cancelled) return;
        const found = res.users.find((u) => u.id === userId) ?? null;
        if (!found) {
          setError("User not found in this organization.");
        } else {
          setMember(found);
          setError(null);
        }
        setLoading(false);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(getErrorMessage(err));
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [userId, validId, version, activeOrg?.id]);

  if (loading) {
    return (
      <div className="page flex flex-1 items-center justify-center text-sm text-muted-foreground">
        Loading user…
      </div>
    );
  }

  if (!validId || error || !member || !activeOrg) {
    return (
      <ViewRecordLayout
        eyebrow="User"
        title="User not found"
        backHref="/users"
        backLabel="All users"
      >
        <div className="rounded-lg border border-border bg-card p-8 text-center">
          <p className="text-sm text-muted-foreground">
            {!validId
              ? "Missing user ID."
              : (error ?? "This user could not be loaded.")}
          </p>
          <Button size="sm" className="mt-4" asChild>
            <Link href="/users">Back to users</Link>
          </Button>
        </div>
      </ViewRecordLayout>
    );
  }

  const canEdit = canManageUsers && (member.role !== "owner" || member.isSelf);
  const roleMeta = auth?.roles?.find((r) => r.slug === member.role);

  return (
    <>
      <ViewRecordLayout
        eyebrow="User Details"
        title={member.name}
        subtitle={`${member.email} · ${activeOrg.name}`}
        backHref="/users"
        backLabel="All users"
        badge={
          <div className="flex items-center gap-1.5">
            <Badge variant="secondary">{roleLabel(member.role)}</Badge>
            {member.isSelf && <Badge variant="outline">You</Badge>}
          </div>
        }
        actions={
          canEdit ? (
            <Button type="button" size="sm" onClick={() => setEditing(true)}>
              <Pencil className="size-3.5" aria-hidden="true" />
              Edit user
            </Button>
          ) : null
        }
      >
        <DetailSection title="Account Information">
          <DetailItem label="User ID" value={`#${member.id}`} mono />
          <DetailItem label="Full Name" value={member.name} />
          <DetailItem label="Email Address" value={member.email} />
          <DetailItem label="Organization" value={activeOrg.name} />
          <DetailItem label="Role" value={roleMeta?.label || roleLabel(member.role)} />
          <DetailItem
            label="Joined"
            value={new Date(member.joinedAt).toLocaleDateString("en-IN", {
              dateStyle: "medium",
            })}
          />
        </DetailSection>

        <DetailSection title="Role & Access Permissions" className="flex-1">
          <DetailItem
            label="Role Description"
            value={roleMeta?.description || "Configured organization access role."}
            fullWidth
          />
          <DetailItem
            label="Can Manage Users"
            value={
              member.role === "owner" || roleMeta?.canManageUsers ? "Yes" : "No"
            }
          />
          <DetailItem
            label="Can Manage Roles"
            value={
              member.role === "owner" || roleMeta?.canManageRoles ? "Yes" : "No"
            }
          />
        </DetailSection>
      </ViewRecordLayout>

      {editing && (
        <UserDialog
          user={member}
          orgName={activeOrg.name}
          onOpenChange={(open) => {
            if (!open) setEditing(false);
          }}
          onSaved={(msg) => {
            setEditing(false);
            notify(msg);
            refresh();
            void refreshAuth();
          }}
        />
      )}
    </>
  );
}

export default function UserViewPage() {
  return (
    <React.Suspense fallback={null}>
      <UserViewInner />
    </React.Suspense>
  );
}
