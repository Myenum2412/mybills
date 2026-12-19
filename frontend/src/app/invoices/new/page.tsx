"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Plus, Save } from "lucide-react";

import { useApp } from "@/components/AppProvider";
import { useAuth } from "@/components/AuthProvider";
import { QuickCustomerDialog } from "@/components/QuickCustomerDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, ApiError, getErrorMessage } from "@/lib/api";
import { loadCustomers, type CustomerData } from "@/lib/customers";
import { getDropdownOptions } from "@/lib/dropdown-options";
import { todayParam } from "@/lib/format";
import { loadStockItems } from "@/lib/stocks";
import type { Bill } from "@/lib/types";
import {
  formatInvoiceWhatsAppMessage,
  loadWhatsAppSettings,
} from "@/lib/whatsapp-config";

const selectClass =
  "h-9 w-full rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40";
const textareaClass =
  "w-full resize-y rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40";

function BillFormInner({
  orgId,
  orgName,
  existingBill,
}: {
  orgId: number;
  orgName?: string;
  existingBill: Bill | null;
}) {
  const router = useRouter();
  const { notify, refresh } = useApp();
  const isEditing = Boolean(existingBill);

  const initialWaSettings = React.useMemo(
    () =>
      isEditing
        ? { autoSendOnCreate: false, defaultPhone: "" }
        : loadWhatsAppSettings(orgId),
    [isEditing, orgId],
  );

  const [customers, setCustomers] = React.useState<CustomerData[]>(() =>
    loadCustomers(orgId).filter((c) => c.customerName.trim()),
  );
  const stockItems = React.useMemo(
    () =>
      isEditing ? [] : loadStockItems(orgId).filter((s) => s.itemName.trim()),
    [isEditing, orgId],
  );
  const categoryOptions = React.useMemo(
    () => getDropdownOptions(orgId, "invoiceCategories"),
    [orgId],
  );

  const [customerDialogOpen, setCustomerDialogOpen] = React.useState(false);
  const [selectedStockId, setSelectedStockId] = React.useState("");
  const [selectedCustomerId, setSelectedCustomerId] = React.useState(() => {
    if (!existingBill?.vendor) return "";
    const match = loadCustomers(orgId).find(
      (c) =>
        c.customerName.trim().toLowerCase() ===
        existingBill.vendor.trim().toLowerCase(),
    );
    return match?.id ?? "";
  });

  const [title, setTitle] = React.useState(existingBill?.title ?? "");
  const [vendor, setVendor] = React.useState(existingBill?.vendor ?? "");
  const [amount, setAmount] = React.useState(
    existingBill ? String(existingBill.amount) : "",
  );
  const [category, setCategory] = React.useState(
    existingBill?.category ?? "Utilities",
  );
  const mergedCategoryOptions = React.useMemo(() => {
    const trimmed = category.trim();
    if (trimmed && !categoryOptions.includes(trimmed)) {
      return [trimmed, ...categoryOptions];
    }
    return categoryOptions;
  }, [category, categoryOptions]);
  const [dueDate, setDueDate] = React.useState(
    existingBill?.dueDate ?? todayParam(),
  );
  const [notes, setNotes] = React.useState(existingBill?.notes ?? "");
  const [paid, setPaid] = React.useState(
    existingBill ? existingBill.status === "paid" : false,
  );
  const [autoSendWhatsApp, setAutoSendWhatsApp] = React.useState(
    initialWaSettings.autoSendOnCreate,
  );
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [formError, setFormError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  function handleCustomerCreated(created: CustomerData) {
    setCustomers((prev) => [
      created,
      ...prev.filter((item) => item.id !== created.id),
    ]);
    setSelectedCustomerId(created.id);
    setVendor(created.customerName);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    const nextErrors: Record<string, string> = {};
    if (!title.trim()) nextErrors.title = "Give this bill a title";
    const numericAmount = Number(amount);
    if (!amount.trim() || !Number.isFinite(numericAmount) || numericAmount <= 0) {
      nextErrors.amount = "Enter an amount greater than 0";
    }
    if (!dueDate) nextErrors.dueDate = "Pick a due date";

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      setFormError(null);
      return;
    }

    setSubmitting(true);
    setErrors({});
    setFormError(null);

    const payload = {
      title: title.trim(),
      vendor: vendor.trim(),
      amount: numericAmount,
      category: category.trim() || "Other",
      dueDate,
      notes: notes.trim(),
      paid,
    };

    try {
      if (existingBill) {
        await api.updateBill(existingBill.id, payload);
        refresh();
        notify("Bill updated");
        router.push(`/invoices/${existingBill.id}`);
        return;
      }

      const created = await api.createBill(payload);
      const selectedCustomer = customers.find((c) => c.id === selectedCustomerId);
      const vendorMatch = customers.find(
        (c) =>
          c.customerName.trim().toLowerCase() === vendor.trim().toLowerCase(),
      );
      const targetWhatsAppPhone =
        selectedCustomer?.phone.trim() ||
        vendorMatch?.phone.trim() ||
        initialWaSettings.defaultPhone.trim();

      refresh();

      if (autoSendWhatsApp && targetWhatsAppPhone) {
        try {
          const res = await fetch("/api/whatsapp/send", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "same-origin",
            body: JSON.stringify({
              phone: targetWhatsAppPhone,
              message: formatInvoiceWhatsAppMessage(created, orgName),
            }),
          });
          if (res.ok) {
            notify("Invoice created and sent on WhatsApp");
          } else {
            const data = (await res.json().catch(() => ({}))) as {
              error?: string;
            };
            notify(
              `Invoice saved, but WhatsApp send failed: ${data.error || "unable to send"}`,
              "error",
            );
          }
        } catch {
          notify(
            "Invoice saved, but couldn't reach the WhatsApp service",
            "error",
          );
        }
      } else if (autoSendWhatsApp) {
        notify(
          "Invoice added — select a customer with a phone or set a default WhatsApp number in Settings to auto-send",
        );
      } else {
        notify("Bill added");
      }

      router.push("/invoices");
    } catch (error) {
      if (error instanceof ApiError && error.field) {
        setErrors({ [error.field]: error.message });
      } else {
        setFormError(getErrorMessage(error));
      }
      setSubmitting(false);
    }
  }

  return (
    <div className="page">
      <header className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">{isEditing ? "Edit Invoice" : "New Invoice"}</p>
          <h1
            className="text-[clamp(30px,3.6vw,40px)] leading-[1.05] font-normal tracking-[-0.01em]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            {isEditing ? "Edit bill" : "Add a bill"}
          </h1>
          <p className="page-sub">
            {isEditing
              ? "Update the details or change its payment status."
              : "Track a recurring or one-off payment."}
          </p>
        </div>

        <Button type="button" variant="outline" size="sm" asChild>
          <Link href={existingBill ? `/invoices/${existingBill.id}` : "/invoices"}>
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            {existingBill ? "Back to invoice" : "All invoices"}
          </Link>
        </Button>
      </header>

      <form
        onSubmit={handleSubmit}
        className="flex w-full flex-1 flex-col space-y-5"
        noValidate
      >
        {formError && (
          <div className="form-error-banner" role="alert">
            {formError}
          </div>
        )}

        <section className="rounded-lg border border-border bg-card p-5 sm:p-6">
          <h2 className="mb-4 text-sm font-semibold text-foreground">
            Customer &amp; Quick Auto-fill
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {!isEditing && stockItems.length > 0 && (
              <div className="grid gap-1.5">
                <Label htmlFor="bill-stock-pick">
                  Item from Stocks{" "}
                  <span className="font-normal text-muted-foreground">
                    auto-fill
                  </span>
                </Label>
                <select
                  id="bill-stock-pick"
                  value={selectedStockId}
                  onChange={(event) => {
                    const nextId = event.target.value;
                    setSelectedStockId(nextId);
                    const item = stockItems.find((s) => s.id === nextId);
                    if (!item) return;
                    setTitle(item.itemName);
                    const rate =
                      item.sellingRate.trim() || item.purchaseRate.trim();
                    if (rate) setAmount(rate);
                    if (item.category.trim()) setCategory(item.category.trim());
                    if (!vendor.trim() && item.brand.trim()) {
                      setVendor(item.brand.trim());
                    }
                    const detailParts = [
                      item.sku ? `SKU: ${item.sku}` : "",
                      item.unit ? `Unit: ${item.unit}` : "",
                      item.gstPercentage ? `GST: ${item.gstPercentage}%` : "",
                    ].filter(Boolean);
                    if (detailParts.length > 0) {
                      setNotes(detailParts.join(" · "));
                    }
                    setErrors((prev) => ({
                      ...prev,
                      title: "",
                      amount: "",
                    }));
                  }}
                  className={selectClass}
                >
                  <option value="">Select stock item…</option>
                  {stockItems.map((item) => {
                    const rate =
                      item.sellingRate.trim() || item.purchaseRate.trim();
                    return (
                      <option key={item.id} value={item.id}>
                        {item.itemName}
                        {rate ? ` (₹${rate})` : ""}
                      </option>
                    );
                  })}
                </select>
              </div>
            )}

            <div className="grid gap-1.5">
              <Label htmlFor="bill-customer-pick">
                Customer{" "}
                <span className="font-normal text-muted-foreground">
                  auto-fill
                </span>
              </Label>
              <div className="flex items-center gap-2">
                <select
                  id="bill-customer-pick"
                  value={selectedCustomerId}
                  onChange={(event) => {
                    const nextId = event.target.value;
                    setSelectedCustomerId(nextId);
                    const cust = customers.find((c) => c.id === nextId);
                    if (!cust) return;
                    setVendor(cust.customerName);
                  }}
                  className={`${selectClass} min-w-0 flex-1`}
                >
                  <option value="">Select customer…</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.customerName}
                      {c.phone ? ` · ${c.phone}` : ""}
                    </option>
                  ))}
                </select>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="size-9 shrink-0"
                  onClick={() => setCustomerDialogOpen(true)}
                  aria-label="Add new customer"
                  title="Add new customer"
                >
                  <Plus className="size-4" aria-hidden="true" />
                </Button>
              </div>
            </div>
          </div>
        </section>

        <section className="flex-1 rounded-lg border border-border bg-card p-5 sm:p-6">
          <h2 className="mb-4 text-sm font-semibold text-foreground">
            Bill Details
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-1.5 sm:col-span-2">
              <Label htmlFor="bill-title">
                Title <span className="text-destructive">*</span>
              </Label>
              <Input
                id="bill-title"
                name="title"
                type="text"
                placeholder="e.g. Electricity bill"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                maxLength={120}
                aria-invalid={Boolean(errors.title)}
                aria-describedby={errors.title ? "bill-title-error" : undefined}
                className="h-9 bg-background"
                autoFocus={!isEditing}
              />
              {errors.title && (
                <p className="text-xs text-destructive" id="bill-title-error">
                  {errors.title}
                </p>
              )}
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="bill-vendor">Vendor / Party</Label>
              <Input
                id="bill-vendor"
                name="vendor"
                type="text"
                list={customers.length > 0 ? "bill-customer-options" : undefined}
                placeholder="e.g. City Power"
                value={vendor}
                onChange={(event) => setVendor(event.target.value)}
                maxLength={120}
                aria-invalid={Boolean(errors.vendor)}
                className="h-9 bg-background"
              />
              {customers.length > 0 && (
                <datalist id="bill-customer-options">
                  {customers.map((c) => (
                    <option key={c.id} value={c.customerName} />
                  ))}
                </datalist>
              )}
              {errors.vendor && (
                <p className="text-xs text-destructive">{errors.vendor}</p>
              )}
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="bill-amount">
                Amount (₹) <span className="text-destructive">*</span>
              </Label>
              <div className="relative">
                <span
                  className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-muted-foreground"
                  aria-hidden="true"
                >
                  ₹
                </span>
                <Input
                  id="bill-amount"
                  name="amount"
                  type="number"
                  inputMode="decimal"
                  min="0.01"
                  step="0.01"
                  placeholder="0.00"
                  value={amount}
                  onChange={(event) => setAmount(event.target.value)}
                  aria-invalid={Boolean(errors.amount)}
                  aria-describedby={errors.amount ? "bill-amount-error" : undefined}
                  className="h-9 bg-background pl-7 tabular-nums"
                />
              </div>
              {errors.amount && (
                <p className="text-xs text-destructive" id="bill-amount-error">
                  {errors.amount}
                </p>
              )}
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="bill-category">Category</Label>
              <select
                id="bill-category"
                name="category"
                value={category}
                onChange={(event) => setCategory(event.target.value)}
                aria-invalid={Boolean(errors.category)}
                className={selectClass}
              >
                {mergedCategoryOptions.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
              {errors.category && (
                <p className="text-xs text-destructive">{errors.category}</p>
              )}
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="bill-due-date">
                Due date <span className="text-destructive">*</span>
              </Label>
              <Input
                id="bill-due-date"
                name="dueDate"
                type="date"
                value={dueDate}
                onChange={(event) => setDueDate(event.target.value)}
                aria-invalid={Boolean(errors.dueDate)}
                aria-describedby={errors.dueDate ? "bill-due-error" : undefined}
                className="h-9 bg-background"
              />
              {errors.dueDate && (
                <p className="text-xs text-destructive" id="bill-due-error">
                  {errors.dueDate}
                </p>
              )}
            </div>

            <div className="grid gap-1.5 sm:col-span-2">
              <Label htmlFor="bill-notes">
                Notes{" "}
                <span className="font-normal text-muted-foreground">
                  optional
                </span>
              </Label>
              <textarea
                id="bill-notes"
                name="notes"
                rows={3}
                placeholder="Account number, plan details, reminders…"
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                maxLength={2000}
                aria-invalid={Boolean(errors.notes)}
                className={textareaClass}
              />
              {errors.notes && (
                <p className="text-xs text-destructive">{errors.notes}</p>
              )}
            </div>

            <div className="grid gap-3 pt-1 sm:col-span-2 sm:grid-cols-2">
              <label className="paid-toggle">
                <input
                  type="checkbox"
                  checked={paid}
                  onChange={(event) => setPaid(event.target.checked)}
                />
                <span className="switch" aria-hidden="true" />
                <span className="paid-toggle-text">
                  <strong>{paid ? "Already paid" : "Not paid yet"}</strong>
                  <small>
                    {paid
                      ? "This bill will show as settled."
                      : "It will stay in your outstanding balance."}
                  </small>
                </span>
              </label>

              {!isEditing && (
                <label className="paid-toggle">
                  <input
                    type="checkbox"
                    checked={autoSendWhatsApp}
                    onChange={(event) => setAutoSendWhatsApp(event.target.checked)}
                  />
                  <span className="switch" aria-hidden="true" />
                  <span className="paid-toggle-text">
                    <strong>Send on WhatsApp automatically</strong>
                    <small>
                      {autoSendWhatsApp
                        ? "Sends invoice details to the customer or default WhatsApp number right after saving."
                        : "Save invoice only without sending a WhatsApp message."}
                    </small>
                  </span>
                </label>
              )}
            </div>
          </div>
        </section>

        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button type="button" variant="outline" size="sm" asChild>
            <Link href={existingBill ? `/invoices/${existingBill.id}` : "/invoices"}>
              Cancel
            </Link>
          </Button>
          <Button type="submit" size="sm" disabled={submitting}>
            <Save className="size-3.5" aria-hidden="true" />
            {submitting
              ? "Saving…"
              : isEditing
                ? "Save changes"
                : "Add bill"}
          </Button>
        </div>
      </form>

      <QuickCustomerDialog
        open={customerDialogOpen}
        onOpenChange={setCustomerDialogOpen}
        orgId={orgId}
        onCreated={handleCustomerCreated}
      />
    </div>
  );
}

function NewBillContent() {
  const { auth } = useAuth();
  const searchParams = useSearchParams();
  const orgId = auth?.activeOrgId ?? auth?.organizations[0]?.id ?? 0;
  const orgName = auth?.organizations.find((o) => o.id === orgId)?.name;

  const idParam = searchParams.get("id");
  const billId = idParam ? Number(idParam) : 0;
  const isValidEditId = Boolean(idParam) && Number.isFinite(billId) && billId > 0;

  const [existingBill, setExistingBill] = React.useState<Bill | null>(null);
  const [loading, setLoading] = React.useState(isValidEditId);
  const [loadError, setLoadError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!isValidEditId) {
      return;
    }
    let cancelled = false;
    api
      .getBill(billId)
      .then((data) => {
        if (!cancelled) {
          setExistingBill(data);
          setLoadError(null);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setLoadError(getErrorMessage(err));
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [billId, isValidEditId]);

  if (!auth || !orgId) return null;

  if (loading) {
    return (
      <div className="page flex flex-1 items-center justify-center text-sm text-muted-foreground">
        Loading invoice…
      </div>
    );
  }

  if (isValidEditId && (loadError || !existingBill)) {
    return (
      <div className="page">
        <div className="rounded-lg border border-border bg-card p-8 text-center">
          <p className="text-sm text-muted-foreground">
            {loadError ?? "This invoice could not be found."}
          </p>
          <Button size="sm" className="mt-4" asChild>
            <Link href="/invoices">Back to invoices</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <BillFormInner
      key={`${orgId}:${isValidEditId ? billId : "new"}`}
      orgId={orgId}
      orgName={orgName}
      existingBill={isValidEditId ? existingBill : null}
    />
  );
}

export default function NewInvoicePage() {
  return (
    <React.Suspense fallback={null}>
      <NewBillContent />
    </React.Suspense>
  );
}
