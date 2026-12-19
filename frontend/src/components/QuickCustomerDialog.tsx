"use client";

import * as React from "react";
import { Save } from "lucide-react";

import { useApp } from "@/components/AppProvider";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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

const selectClass =
  "h-9 w-full rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40";
const textareaClass =
  "w-full resize-y rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40";

interface QuickCustomerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  orgId: number;
  onCreated: (customer: CustomerData) => void;
}

export function QuickCustomerDialog({
  open,
  onOpenChange,
  orgId,
  onCreated,
}: QuickCustomerDialogProps) {
  const { notify } = useApp();
  const [form, setForm] = React.useState<CustomerData>(() =>
    createBlankCustomer(),
  );
  const [errors, setErrors] = React.useState<Record<string, string>>({});

  function resetForm() {
    setForm(createBlankCustomer());
    setErrors({});
  }

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen) {
      resetForm();
    }
    onOpenChange(nextOpen);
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
    event.stopPropagation();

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

    try {
      const list = loadCustomers(orgId);
      saveCustomers(orgId, [stamped, ...list]);
      onCreated(stamped);
      resetForm();
      onOpenChange(false);
      notify("Customer added and selected");
    } catch {
      notify("Couldn't save customer in this browser", "error");
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Add Customer</DialogTitle>
          <DialogDescription>
            Create a new customer without leaving this invoice. It will be
            selected automatically after saving.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-1.5 sm:col-span-2">
              <Label htmlFor="qc-name">
                Customer Name <span className="text-destructive">*</span>
              </Label>
              <Input
                id="qc-name"
                value={form.customerName}
                onChange={(e) => setField("customerName", e.target.value)}
                placeholder="Enter customer name"
                aria-invalid={Boolean(errors.customerName)}
                className="h-9 bg-background"
                autoFocus
              />
              {errors.customerName && (
                <p className="text-xs text-destructive">{errors.customerName}</p>
              )}
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="qc-phone">Phone / WhatsApp</Label>
              <Input
                id="qc-phone"
                type="tel"
                inputMode="tel"
                value={form.phone}
                onChange={(e) => setField("phone", e.target.value)}
                placeholder="+91 98765 43210"
                className="h-9 bg-background"
              />
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="qc-email">Email</Label>
              <Input
                id="qc-email"
                type="email"
                value={form.email}
                onChange={(e) => setField("email", e.target.value)}
                placeholder="name@company.com"
                aria-invalid={Boolean(errors.email)}
                className="h-9 bg-background"
              />
              {errors.email && (
                <p className="text-xs text-destructive">{errors.email}</p>
              )}
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="qc-gst">GST Number</Label>
              <Input
                id="qc-gst"
                value={form.gstNumber}
                onChange={(e) => setField("gstNumber", e.target.value)}
                placeholder="e.g. 29ABCDE1234F1Z5"
                className="h-9 bg-background"
              />
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="qc-status">Status</Label>
              <select
                id="qc-status"
                value={form.status}
                onChange={(e) =>
                  setField("status", e.target.value as CustomerStatus)
                }
                className={selectClass}
              >
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>

            <div className="grid gap-1.5 sm:col-span-2">
              <Label htmlFor="qc-address">Address</Label>
              <textarea
                id="qc-address"
                rows={2}
                value={form.billingAddress}
                onChange={(e) => setField("billingAddress", e.target.value)}
                placeholder="Billing address"
                className={textareaClass}
              />
            </div>

            <div className="grid gap-1.5 sm:col-span-2">
              <Label htmlFor="qc-notes">Notes</Label>
              <textarea
                id="qc-notes"
                rows={2}
                value={form.notes}
                onChange={(e) => setField("notes", e.target.value)}
                placeholder="Optional notes"
                className={textareaClass}
              />
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => handleOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" size="sm">
              <Save className="size-3.5" aria-hidden="true" />
              Save customer
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
