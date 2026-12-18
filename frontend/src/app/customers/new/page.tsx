"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, RotateCcw, Save } from "lucide-react";

import { useApp } from "@/components/AppProvider";
import { useAuth } from "@/components/AuthProvider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  createBlankCustomer,
  loadCustomers,
  saveCustomers,
  validateCustomer,
  type CustomerData,
  type CustomerStatus,
} from "@/lib/customers";

const inputClass =
  "h-9 w-full rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40";
const textareaClass =
  "w-full resize-y rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40";

function CustomerFormInner({
  orgId,
  initialId,
}: {
  orgId: number;
  initialId: string | null;
}) {
  const router = useRouter();
  const { notify } = useApp();
  const [form, setForm] = React.useState<CustomerData>(() => {
    if (initialId) {
      const found = loadCustomers(orgId).find((item) => item.id === initialId);
      if (found) return found;
    }
    return createBlankCustomer();
  });
  const [isEditingExisting, setIsEditingExisting] = React.useState(() =>
    Boolean(initialId && loadCustomers(orgId).some((c) => c.id === initialId)),
  );
  const [errors, setErrors] = React.useState<Record<string, string>>({});

  function setField<K extends keyof CustomerData>(
    key: K,
    value: CustomerData[K],
  ) {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (errors[key as string]) {
      setErrors((prev) => {
        const copy = { ...prev };
        delete copy[key as string];
        return copy;
      });
    }
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const validation = validateCustomer(form);
    if (Object.keys(validation).length > 0) {
      setErrors(validation);
      return;
    }
    const stamped: CustomerData = {
      ...form,
      customerName: form.customerName.trim(),
      contactPerson: form.contactPerson.trim(),
      email: form.email.trim(),
      phone: form.phone.trim(),
      gstNumber: form.gstNumber.trim(),
      billingAddress: form.billingAddress.trim(),
      city: form.city.trim(),
      state: form.state.trim(),
      postalCode: form.postalCode.trim(),
      country: form.country.trim(),
      notes: form.notes.trim(),
      updatedAt: new Date().toISOString(),
    };
    const list = loadCustomers(orgId);
    const exists = list.some((item) => item.id === stamped.id);
    const next = exists
      ? list.map((item) => (item.id === stamped.id ? stamped : item))
      : [stamped, ...list];

    try {
      saveCustomers(orgId, next);
      notify(exists ? "Customer updated" : "Customer saved");
      router.push("/customers");
    } catch {
      notify("Couldn't save customer in this browser", "error");
    }
  }

  function handleReset() {
    setForm(createBlankCustomer());
    setIsEditingExisting(false);
    setErrors({});
    router.replace("/customers/new");
  }

  return (
    <div className="page">
      <header className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Customers</p>
          <h1
            className="text-[clamp(30px,3.6vw,40px)] leading-[1.05] font-normal tracking-[-0.01em]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            {isEditingExisting ? "Edit Customer" : "New Customer"}
          </h1>
        </div>
        <Button type="button" variant="outline" size="sm" asChild>
          <Link href="/customers">
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            All customers
          </Link>
        </Button>
      </header>

      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        <section className="rounded-lg border border-border bg-card">
          <div className="border-b border-border px-5 py-3.5">
            <h2 className="text-sm font-semibold text-foreground">
              Customer Information
            </h2>
          </div>
          <div className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
            <div className="grid gap-1.5">
              <Label htmlFor="cu-name">
                Customer Name <span className="text-destructive">*</span>
              </Label>
              <Input
                id="cu-name"
                value={form.customerName}
                onChange={(e) => setField("customerName", e.target.value)}
                aria-invalid={Boolean(errors.customerName)}
                className="h-9 bg-background"
              />
              {errors.customerName && (
                <p className="text-xs text-destructive">{errors.customerName}</p>
              )}
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="cu-contact">Contact Person</Label>
              <Input
                id="cu-contact"
                value={form.contactPerson}
                onChange={(e) => setField("contactPerson", e.target.value)}
                className="h-9 bg-background"
              />
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="cu-status">Status</Label>
              <select
                id="cu-status"
                value={form.status}
                onChange={(e) =>
                  setField("status", e.target.value as CustomerStatus)
                }
                className={inputClass}
              >
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="cu-phone">Phone Number</Label>
              <Input
                id="cu-phone"
                type="tel"
                value={form.phone}
                onChange={(e) => setField("phone", e.target.value)}
                className="h-9 bg-background"
              />
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="cu-email">Email Address</Label>
              <Input
                id="cu-email"
                type="email"
                value={form.email}
                onChange={(e) => setField("email", e.target.value)}
                aria-invalid={Boolean(errors.email)}
                className="h-9 bg-background"
              />
              {errors.email && (
                <p className="text-xs text-destructive">{errors.email}</p>
              )}
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="cu-gst">GST Number</Label>
              <Input
                id="cu-gst"
                value={form.gstNumber}
                onChange={(e) => setField("gstNumber", e.target.value)}
                className="h-9 bg-background"
              />
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="cu-credit">Credit Limit (₹)</Label>
              <Input
                id="cu-credit"
                type="number"
                min="0"
                step="any"
                value={form.creditLimit}
                onChange={(e) => setField("creditLimit", e.target.value)}
                aria-invalid={Boolean(errors.creditLimit)}
                className="h-9 bg-background tabular-nums"
              />
              {errors.creditLimit && (
                <p className="text-xs text-destructive">{errors.creditLimit}</p>
              )}
            </div>
          </div>
        </section>

        <section className="rounded-lg border border-border bg-card">
          <div className="border-b border-border px-5 py-3.5">
            <h2 className="text-sm font-semibold text-foreground">
              Billing Address &amp; Notes
            </h2>
          </div>
          <div className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
            <div className="grid gap-1.5 sm:col-span-2 lg:col-span-4">
              <Label htmlFor="cu-address">Street Address</Label>
              <Input
                id="cu-address"
                value={form.billingAddress}
                onChange={(e) => setField("billingAddress", e.target.value)}
                className="h-9 bg-background"
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="cu-city">City</Label>
              <Input
                id="cu-city"
                value={form.city}
                onChange={(e) => setField("city", e.target.value)}
                className="h-9 bg-background"
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="cu-state">State</Label>
              <Input
                id="cu-state"
                value={form.state}
                onChange={(e) => setField("state", e.target.value)}
                className="h-9 bg-background"
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="cu-postal">Postal Code</Label>
              <Input
                id="cu-postal"
                value={form.postalCode}
                onChange={(e) => setField("postalCode", e.target.value)}
                className="h-9 bg-background"
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="cu-country">Country</Label>
              <Input
                id="cu-country"
                value={form.country}
                onChange={(e) => setField("country", e.target.value)}
                className="h-9 bg-background"
              />
            </div>
            <div className="grid gap-1.5 sm:col-span-2 lg:col-span-4">
              <Label htmlFor="cu-notes">Notes</Label>
              <textarea
                id="cu-notes"
                rows={3}
                value={form.notes}
                onChange={(e) => setField("notes", e.target.value)}
                className={textareaClass}
              />
            </div>
          </div>
        </section>

        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button type="button" variant="outline" size="sm" onClick={handleReset}>
            <RotateCcw className="size-3.5" aria-hidden="true" />
            Clear form
          </Button>
          <Button type="submit" size="sm">
            <Save className="size-3.5" aria-hidden="true" />
            {isEditingExisting ? "Update customer" : "Save customer"}
          </Button>
        </div>
      </form>
    </div>
  );
}

function NewCustomerContent() {
  const { auth } = useAuth();
  const searchParams = useSearchParams();
  const orgId = auth?.activeOrgId ?? auth?.organizations[0]?.id ?? 0;
  if (!auth || !orgId) return null;
  const id = searchParams.get("id");
  return (
    <CustomerFormInner key={`${orgId}:${id ?? "new"}`} orgId={orgId} initialId={id} />
  );
}

export default function NewCustomerPage() {
  return (
    <React.Suspense fallback={null}>
      <NewCustomerContent />
    </React.Suspense>
  );
}
