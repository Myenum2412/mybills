"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Pencil } from "lucide-react";

import { useAuth } from "@/components/AuthProvider";
import {
  DetailItem,
  DetailSection,
  ViewRecordLayout,
} from "@/components/ViewRecordLayout";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { loadCustomers } from "@/lib/customers";
import { formatMoney, initials } from "@/lib/format";

function CustomerViewInner({ orgId }: { orgId: number }) {
  const params = useSearchParams();
  const id = params.get("id") ?? "";
  const customer = React.useMemo(
    () => loadCustomers(orgId).find((item) => item.id === id) ?? null,
    [orgId, id],
  );

  if (!customer) {
    return (
      <ViewRecordLayout
        eyebrow="Customer"
        title="Customer not found"
        backHref="/customers"
        backLabel="All customers"
      >
        <div className="rounded-lg border border-border bg-card p-8 text-center">
          <p className="text-sm text-muted-foreground">
            This customer record could not be found.
          </p>
          <Button size="sm" className="mt-4" asChild>
            <Link href="/customers">Back to customers</Link>
          </Button>
        </div>
      </ViewRecordLayout>
    );
  }

  return (
    <ViewRecordLayout
      eyebrow="Customer Details"
      title={customer.customerName}
      subtitle={[customer.contactPerson, customer.city, customer.state]
        .filter(Boolean)
        .join(" · ")}
      backHref="/customers"
      backLabel="All customers"
      badge={
        <Badge variant={customer.status === "Active" ? "default" : "outline"}>
          {customer.status}
        </Badge>
      }
      actions={
        <Button size="sm" asChild>
          <Link href={`/customers/new?id=${encodeURIComponent(customer.id)}`}>
            <Pencil className="size-3.5" aria-hidden="true" />
            Edit customer
          </Link>
        </Button>
      }
    >
      <section className="flex flex-wrap items-center gap-5 rounded-lg border border-border bg-card p-5 shadow-[var(--shadow-card)]">
        <Avatar className="size-20 shrink-0 border border-border after:hidden">
          {customer.avatarDataUrl ? (
            <AvatarImage
              src={customer.avatarDataUrl}
              alt={customer.customerName}
              className="object-cover"
            />
          ) : null}
          <AvatarFallback className="bg-[var(--surface-2)] text-xl font-semibold text-foreground">
            {initials(customer.customerName || "CU")}
          </AvatarFallback>
        </Avatar>
        <div className="min-w-0 flex-1 space-y-1">
          <p className="text-xs font-medium uppercase tracking-[0.06em] text-muted-foreground">
            Customer Avatar
          </p>
          <p className="text-lg font-semibold text-foreground break-words">
            {customer.customerName}
          </p>
          <p className="text-sm text-muted-foreground">
            {[customer.contactPerson, customer.phone, customer.email]
              .filter(Boolean)
              .join(" · ") || "No contact details"}
          </p>
        </div>
      </section>

      <DetailSection title="Contact & Tax Details">
        <DetailItem label="Customer Name" value={customer.customerName} />
        <DetailItem label="Contact Person" value={customer.contactPerson} />
        <DetailItem label="Status" value={customer.status} />
        <DetailItem label="Phone / WhatsApp" value={customer.phone} />
        <DetailItem label="Email" value={customer.email} />
        <DetailItem label="GST Number" value={customer.gstNumber} mono />
        <DetailItem
          label="Credit Limit"
          value={
            customer.creditLimit.trim()
              ? formatMoney(Number(customer.creditLimit))
              : ""
          }
        />
        <DetailItem
          label="Last Updated"
          value={
            customer.updatedAt
              ? new Date(customer.updatedAt).toLocaleString("en-IN", {
                  dateStyle: "medium",
                  timeStyle: "short",
                })
              : ""
          }
        />
      </DetailSection>

      <DetailSection title="Address & Notes" className="flex-1">
        <DetailItem label="Address" value={customer.billingAddress} fullWidth />
        <DetailItem label="City" value={customer.city} />
        <DetailItem label="State" value={customer.state} />
        <DetailItem label="Postal Code" value={customer.postalCode} mono />
        <DetailItem label="Country" value={customer.country} />
        <DetailItem label="Notes" value={customer.notes} fullWidth />
      </DetailSection>
    </ViewRecordLayout>
  );
}

function CustomerViewContent() {
  const { auth } = useAuth();
  const orgId = auth?.activeOrgId ?? auth?.organizations[0]?.id ?? 0;
  if (!auth || !orgId) return null;
  return <CustomerViewInner key={orgId} orgId={orgId} />;
}

export default function CustomerViewPage() {
  return (
    <React.Suspense fallback={null}>
      <CustomerViewContent />
    </React.Suspense>
  );
}
