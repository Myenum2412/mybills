"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, Pencil, Plus, Search, Trash2, UsersIcon } from "lucide-react";

import { useApp } from "@/components/AppProvider";
import { useAuth } from "@/components/AuthProvider";
import {
  downloadTableCsv,
  isInteractiveRowClick,
  TableBulkBar,
} from "@/components/TableBulkBar";
import Stats07 from "@/components/stats-07";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  loadCustomers,
  saveCustomers,
  type CustomerData,
} from "@/lib/customers";
import { initials } from "@/lib/format";

function CustomersListInner({ orgId }: { orgId: number }) {
  const router = useRouter();
  const { notify } = useApp();
  const [customers, setCustomers] = React.useState<CustomerData[]>(() =>
    loadCustomers(orgId),
  );
  const [query, setQuery] = React.useState("");
  const [selectedIds, setSelectedIds] = React.useState<Set<string>>(
    () => new Set(),
  );

  const activeCount = customers.filter((c) => c.status === "Active").length;
  const inactiveCount = customers.filter((c) => c.status === "Inactive").length;
  const withGstCount = customers.filter((c) => c.gstNumber.trim()).length;
  const pct = (part: number) =>
    customers.length > 0 ? (part / customers.length) * 100 : 0;

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.customerName.toLowerCase().includes(q) ||
        c.contactPerson.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.gstNumber.toLowerCase().includes(q) ||
        c.city.toLowerCase().includes(q),
    );
  }, [customers, query]);

  const selectedRows = filtered.filter((c) => selectedIds.has(c.id));
  const allSelected =
    filtered.length > 0 && selectedRows.length === filtered.length;
  const someSelected = selectedRows.length > 0 && !allSelected;

  function toggleAll(checked: boolean) {
    setSelectedIds(checked ? new Set(filtered.map((c) => c.id)) : new Set());
  }

  function toggleRow(id: string, checked: boolean) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  function handleBulkExport() {
    downloadTableCsv(
      "customers-selected.csv",
      ["Customer", "Phone / WhatsApp", "Email", "GST Number", "City", "Status"],
      selectedRows.map((c) => [
        c.customerName,
        c.phone,
        c.email,
        c.gstNumber,
        c.city,
        c.status,
      ]),
    );
    notify(
      `Exported ${selectedRows.length} customer${selectedRows.length === 1 ? "" : "s"}`,
    );
  }

  function handleBulkDelete() {
    const idsToDelete = new Set(selectedRows.map((c) => c.id));
    const next = customers.filter((c) => !idsToDelete.has(c.id));
    try {
      saveCustomers(orgId, next);
      setCustomers(next);
      setSelectedIds(new Set());
      notify(
        `Deleted ${idsToDelete.size} customer${idsToDelete.size === 1 ? "" : "s"}`,
      );
    } catch {
      notify("Couldn't delete customers in this browser", "error");
    }
  }

  function handleDelete(id: string) {
    const next = customers.filter((c) => c.id !== id);
    try {
      saveCustomers(orgId, next);
      setCustomers(next);
      setSelectedIds((prev) => {
        const copy = new Set(prev);
        copy.delete(id);
        return copy;
      });
      notify("Customer deleted");
    } catch {
      notify("Couldn't delete customer in this browser", "error");
    }
  }

  return (
    <div className="page">
      <header className="mb-6 grid grid-cols-1 items-center gap-4 lg:grid-cols-[1fr_minmax(260px,360px)_1fr]">
        <div>
          <p className="eyebrow">Directory</p>
          <h1
            className="text-[clamp(34px,4vw,44px)] leading-[1.05] font-normal tracking-[-0.01em]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Customers
          </h1>
          <p className="page-sub">
            Keep track of customer contacts, billing details, and history.
          </p>
        </div>

        <div className="relative mx-auto w-full max-w-sm">
          <Search
            className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search customers…"
            aria-label="Search customers"
            className="h-9 bg-card pl-8 text-sm"
          />
        </div>

        <div className="flex items-center gap-2 lg:justify-end">
          <Button size="sm" asChild>
            <Link href="/customers/new">
              <Plus className="size-3.5" aria-hidden="true" />
              New customer
            </Link>
          </Button>
        </div>
      </header>

      <Stats07
        ariaLabel="Customer statistics"
        items={[
          {
            name: "Total customers",
            percent: customers.length > 0 ? 100 : 0,
            value: String(customers.length),
            detail:
              customers.length === 1
                ? "1 customer"
                : `${customers.length} customers`,
            fill: "var(--chart-1)",
          },
          {
            name: "Active accounts",
            percent: pct(activeCount),
            value: String(activeCount),
            detail: `${activeCount} active`,
            fill: "var(--chart-2)",
          },
          {
            name: "Inactive",
            percent: pct(inactiveCount),
            value: String(inactiveCount),
            detail: `${inactiveCount} inactive`,
            fill: "var(--chart-3)",
          },
          {
            name: "With GST",
            percent: pct(withGstCount),
            value: String(withGstCount),
            detail: `${withGstCount} registered`,
            fill: "var(--chart-4)",
          },
        ]}
      />

      <div className="flex flex-1 flex-col overflow-hidden rounded-lg border border-border bg-card shadow-[var(--shadow-card)]">
        {filtered.length === 0 ? (
          <div className="empty-state flex-1">
            <div className="empty-icon">
              <UsersIcon className="size-5" aria-hidden="true" />
            </div>
            <h3>
              {customers.length === 0
                ? "No customers yet"
                : "No customers match your search"}
            </h3>
            <p>
              {customers.length === 0
                ? "Add customer profiles, contact information, and GST details."
                : "Try searching by name, email, phone, GST number, or city."}
            </p>
            {customers.length === 0 && (
              <Button size="sm" className="mt-3" asChild>
                <Link href="/customers/new">
                  <Plus className="size-3.5" aria-hidden="true" />
                  New customer
                </Link>
              </Button>
            )}
          </div>
        ) : (
          <>
            <TableBulkBar
              count={selectedRows.length}
              onClear={() => setSelectedIds(new Set())}
              onExport={handleBulkExport}
              onDelete={handleBulkDelete}
            />
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b border-border bg-muted/40 text-left text-xs uppercase tracking-[0.05em] text-muted-foreground">
                    <th className="w-10 py-3 pl-4">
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
                        aria-label="Select all customers"
                      />
                    </th>
                    <th className="w-16 px-3 py-3 font-medium">Avatar</th>
                    <th className="px-4 py-3 font-medium">Customer</th>
                  <th className="px-4 py-3 font-medium">Contact</th>
                  <th className="px-4 py-3 font-medium">GST Number</th>
                  <th className="px-4 py-3 font-medium">City</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((customer) => (
                  <tr
                    key={customer.id}
                    data-state={selectedIds.has(customer.id) ? "selected" : undefined}
                    onClick={(event) => {
                      if (isInteractiveRowClick(event.target)) return;
                      router.push(
                        `/customers/view?id=${encodeURIComponent(customer.id)}`,
                      );
                    }}
                    className="cursor-pointer border-b border-border last:border-b-0 hover:bg-muted/20 data-[state=selected]:bg-muted/35"
                  >
                    <td
                      className="w-10 py-3 pl-4"
                      onClick={(event) => event.stopPropagation()}
                    >
                      <Checkbox
                        checked={selectedIds.has(customer.id)}
                        onCheckedChange={(checked) =>
                          toggleRow(customer.id, checked === true)
                        }
                        aria-label={`Select ${customer.customerName}`}
                      />
                    </td>
                    <td className="w-16 px-3 py-3">
                      <Avatar className="size-9 shrink-0 border border-border after:hidden">
                        {customer.avatarDataUrl ? (
                          <AvatarImage
                            src={customer.avatarDataUrl}
                            alt={customer.customerName}
                            className="object-cover"
                          />
                        ) : null}
                        <AvatarFallback className="bg-[var(--surface-2)] text-xs font-semibold text-foreground">
                          {initials(customer.customerName || "CU")}
                        </AvatarFallback>
                      </Avatar>
                    </td>
                    <td className="px-4 py-3">
                      <Link
                        href={`/customers/view?id=${encodeURIComponent(customer.id)}`}
                        className="font-medium text-foreground hover:text-primary hover:underline"
                      >
                        {customer.customerName}
                      </Link>
                      {customer.contactPerson && (
                        <div className="text-xs text-muted-foreground">
                          {customer.contactPerson}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">
                      <div>{customer.phone || "—"}</div>
                      <div>{customer.email || ""}</div>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-foreground">
                      {customer.gstNumber || "—"}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {[customer.city, customer.state]
                        .filter(Boolean)
                        .join(", ") || "—"}
                    </td>
                    <td className="px-4 py-3">
                      <Badge
                        variant={
                          customer.status === "Active" ? "default" : "outline"
                        }
                      >
                        {customer.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1">
                        <Link
                          href={`/customers/view?id=${encodeURIComponent(customer.id)}`}
                          aria-label={`View ${customer.customerName}`}
                          className="icon-btn size-8"
                          title="View"
                        >
                          <Eye className="size-4" aria-hidden="true" />
                        </Link>
                        <Link
                          href={`/customers/new?id=${encodeURIComponent(customer.id)}`}
                          aria-label={`Edit ${customer.customerName}`}
                          className="icon-btn size-8"
                          title="Edit"
                        >
                          <Pencil className="size-4" aria-hidden="true" />
                        </Link>
                        <button
                          type="button"
                          onClick={() => handleDelete(customer.id)}
                          aria-label={`Delete ${customer.customerName}`}
                          className="icon-btn size-8 hover:text-destructive"
                          title="Delete"
                        >
                          <Trash2 className="size-4" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </div>
    </div>
  );
}

export default function CustomersPage() {
  const { auth } = useAuth();
  const orgId = auth?.activeOrgId ?? auth?.organizations[0]?.id ?? 0;
  if (!auth || !orgId) return null;
  return <CustomersListInner key={orgId} orgId={orgId} />;
}
