"use client";

import Link from "next/link";
import { ChevronRightIcon, UsersIcon } from "lucide-react";

import { useAuth } from "@/components/AuthProvider";
import { DropdownOptionsCard } from "@/components/DropdownOptionsCard";
import { SecuritySettingsCard } from "@/components/auth/SecuritySettingsCard";
import { WhatsAppConnectCard } from "@/components/WhatsAppConnectCard";
import { roleLabel } from "@/lib/format";

export default function SettingsPage() {
  const { auth } = useAuth();
  const activeOrg =
    auth?.organizations.find((org) => org.id === auth.activeOrgId) ??
    auth?.organizations[0] ??
    null;

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <p className="eyebrow">Workspace</p>
          <h1>Settings</h1>
          <p className="page-sub">
            Manage workspace access, integrations, and organization tools
            {activeOrg ? ` for ${activeOrg.name}` : ""}.
          </p>
        </div>
      </header>

      <section className="grid gap-4">
        <Link
          href="/users"
          className="card flex items-start justify-between gap-4 p-5 transition-colors hover:border-[#c3bca8]"
        >
          <div className="flex items-start gap-3.5">
            <span className="stat-icon tone-green">
              <UsersIcon className="size-[17px]" />
            </span>
            <div className="min-w-0">
              <h2 className="text-[15.5px] font-semibold text-foreground">
                Users &amp; roles
              </h2>
              <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
                Add teammates, update roles, or remove access
                {activeOrg
                  ? ` (${activeOrg.memberCount} ${
                      activeOrg.memberCount === 1 ? "member" : "members"
                    } · ${roleLabel(activeOrg.role)})`
                  : ""}
                .
              </p>
            </div>
          </div>
          <ChevronRightIcon className="mt-1 size-4 shrink-0 text-muted-foreground" />
        </Link>
      </section>

      <SecuritySettingsCard />
      <DropdownOptionsCard />
      <WhatsAppConnectCard />
    </div>
  );
}
