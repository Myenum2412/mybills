"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ImagePlus, RotateCcw, Save, Trash2 } from "lucide-react";

import { useApp } from "@/components/AppProvider";
import { useAuth } from "@/components/AuthProvider";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { initials } from "@/lib/format";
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
  const [imageError, setImageError] = React.useState<string | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  function handleAvatarSelect(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setImageError("Please select a valid image file (PNG, JPG, or WebP).");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setImageError("Image must be smaller than 5 MB.");
      return;
    }

    setImageError(null);
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      if (!result) {
        setImageError("Could not read image file.");
        return;
      }
      const img = new window.Image();
      img.onload = () => {
        const maxSide = 400;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          setField("avatarDataUrl", result);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        setField("avatarDataUrl", canvas.toDataURL("image/jpeg", 0.84));
      };
      img.onerror = () => setImageError("Unsupported or corrupted image file.");
      img.src = result;
    };
    reader.onerror = () => setImageError("Could not read image file.");
    reader.readAsDataURL(file);
  }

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

      <form
        onSubmit={handleSubmit}
        className="w-full space-y-5"
        noValidate
      >
        <section className="rounded-lg border border-border bg-card">
          <div className="border-b border-border px-5 py-3.5">
            <h2 className="text-sm font-semibold text-foreground">Avatar</h2>
          </div>
          <div className="flex flex-wrap items-center gap-4 p-5">
            <Avatar className="size-20 shrink-0 border border-border after:hidden">
              {form.avatarDataUrl ? (
                <AvatarImage
                  src={form.avatarDataUrl}
                  alt={form.customerName || "Customer avatar"}
                  className="object-cover"
                />
              ) : null}
              <AvatarFallback className="bg-[var(--surface-2)] text-lg font-semibold text-foreground">
                {initials(form.customerName || "CU")}
              </AvatarFallback>
            </Avatar>

            <div className="min-w-0 flex-1 space-y-2">
              <div>
                <Label htmlFor="cu-avatar" className="text-sm font-medium">
                  Customer Photo / Logo
                </Label>
                <p className="text-xs text-muted-foreground">
                  PNG, JPG, or WebP up to 5 MB. Shown in the Avatar column and
                  on the Customer Details page.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileInputRef}
                  id="cu-avatar"
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarSelect}
                  className="sr-only"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <ImagePlus className="size-3.5" aria-hidden="true" />
                  {form.avatarDataUrl ? "Change image" : "Upload image"}
                </Button>
                {form.avatarDataUrl && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setField("avatarDataUrl", "");
                      setImageError(null);
                    }}
                    className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                  >
                    <Trash2 className="size-3.5" aria-hidden="true" />
                    Remove
                  </Button>
                )}
              </div>
              {imageError && (
                <p className="text-xs text-destructive" role="alert">
                  {imageError}
                </p>
              )}
            </div>
          </div>
        </section>

        <section className="rounded-lg border border-border bg-card p-5 sm:p-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-1.5 sm:col-span-2">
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
              <Label htmlFor="cu-phone">Phone / WhatsApp</Label>
              <Input
                id="cu-phone"
                type="tel"
                inputMode="tel"
                value={form.phone}
                onChange={(e) => setField("phone", e.target.value)}
                className="h-9 bg-background"
              />
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="cu-email">Email</Label>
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

            <div className="grid gap-1.5 sm:col-span-2">
              <Label htmlFor="cu-address">Address</Label>
              <textarea
                id="cu-address"
                rows={2}
                value={form.billingAddress}
                onChange={(e) => setField("billingAddress", e.target.value)}
                className={textareaClass}
              />
            </div>

            <div className="grid gap-1.5 sm:col-span-2">
              <Label htmlFor="cu-notes">Notes</Label>
              <textarea
                id="cu-notes"
                rows={2}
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
