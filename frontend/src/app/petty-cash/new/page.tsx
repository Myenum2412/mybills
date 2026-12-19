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
import { getDropdownOptions } from "@/lib/dropdown-options";
import {
  createBlankPettyCashEntry,
  loadPettyCashEntries,
  savePettyCashEntries,
  validatePettyCashEntry,
  type PettyCashEntry,
  type PettyCashType,
} from "@/lib/petty-cash";

const inputClass =
  "h-9 w-full rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40";
const textareaClass =
  "w-full resize-y rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40";

function PettyCashFormInner({
  orgId,
  initialId,
}: {
  orgId: number;
  initialId: string | null;
}) {
  const router = useRouter();
  const { notify } = useApp();
  const [form, setForm] = React.useState<PettyCashEntry>(() => {
    if (initialId) {
      const found = loadPettyCashEntries(orgId).find(
        (item) => item.id === initialId,
      );
      if (found) return found;
    }
    return createBlankPettyCashEntry();
  });
  const [isEditingExisting, setIsEditingExisting] = React.useState(() =>
    Boolean(
      initialId && loadPettyCashEntries(orgId).some((e) => e.id === initialId),
    ),
  );
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const modeOptions = React.useMemo(
    () => getDropdownOptions(orgId, "pettyCashModes"),
    [orgId],
  );

  function setField<K extends keyof PettyCashEntry>(
    key: K,
    value: PettyCashEntry[K],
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
    const validation = validatePettyCashEntry(form);
    if (Object.keys(validation).length > 0) {
      setErrors(validation);
      return;
    }
    const stamped: PettyCashEntry = {
      ...form,
      voucherNumber: form.voucherNumber.trim(),
      category: form.category.trim(),
      party: form.party.trim(),
      description: form.description.trim(),
      reference: form.reference.trim(),
      notes: form.notes.trim(),
      updatedAt: new Date().toISOString(),
    };
    const list = loadPettyCashEntries(orgId);
    const exists = list.some((item) => item.id === stamped.id);
    const next = exists
      ? list.map((item) => (item.id === stamped.id ? stamped : item))
      : [stamped, ...list];

    try {
      savePettyCashEntries(orgId, next);
      notify(exists ? "Entry updated" : "Entry saved");
      router.push("/petty-cash");
    } catch {
      notify("Couldn't save entry in this browser", "error");
    }
  }

  function handleReset() {
    setForm(createBlankPettyCashEntry());
    setIsEditingExisting(false);
    setErrors({});
    router.replace("/petty-cash/new");
  }

  return (
    <div className="page">
      <header className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Petty Cash</p>
          <h1
            className="text-[clamp(30px,3.6vw,40px)] leading-[1.05] font-normal tracking-[-0.01em]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            {isEditingExisting ? "Edit Entry" : "New Petty Cash Entry"}
          </h1>
        </div>
        <Button type="button" variant="outline" size="sm" asChild>
          <Link href="/petty-cash">
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            All entries
          </Link>
        </Button>
      </header>

      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        <section className="rounded-lg border border-border bg-card">
          <div className="border-b border-border px-5 py-3.5">
            <h2 className="text-sm font-semibold text-foreground">
              Voucher Details
            </h2>
          </div>
          <div className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
            <div className="grid gap-1.5">
              <Label htmlFor="pc-voucher">
                Voucher Number <span className="text-destructive">*</span>
              </Label>
              <Input
                id="pc-voucher"
                value={form.voucherNumber}
                onChange={(e) => setField("voucherNumber", e.target.value)}
                aria-invalid={Boolean(errors.voucherNumber)}
                className="h-9 bg-background"
              />
              {errors.voucherNumber && (
                <p className="text-xs text-destructive">
                  {errors.voucherNumber}
                </p>
              )}
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="pc-date">
                Date <span className="text-destructive">*</span>
              </Label>
              <Input
                id="pc-date"
                type="date"
                value={form.date}
                onChange={(e) => setField("date", e.target.value)}
                aria-invalid={Boolean(errors.date)}
                className="h-9 bg-background"
              />
              {errors.date && (
                <p className="text-xs text-destructive">{errors.date}</p>
              )}
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="pc-type">Entry Type</Label>
              <select
                id="pc-type"
                value={form.type}
                onChange={(e) =>
                  setField("type", e.target.value as PettyCashType)
                }
                className={inputClass}
              >
                <option value="Cash Out">Cash Out</option>
                <option value="Cash In">Cash In</option>
              </select>
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="pc-amount">
                Amount (₹) <span className="text-destructive">*</span>
              </Label>
              <Input
                id="pc-amount"
                type="number"
                min="0"
                step="any"
                value={form.amount}
                onChange={(e) => setField("amount", e.target.value)}
                aria-invalid={Boolean(errors.amount)}
                className="h-9 bg-background tabular-nums"
              />
              {errors.amount && (
                <p className="text-xs text-destructive">{errors.amount}</p>
              )}
            </div>

            <div className="grid gap-1.5 sm:col-span-2">
              <Label htmlFor="pc-description">
                Description <span className="text-destructive">*</span>
              </Label>
              <Input
                id="pc-description"
                value={form.description}
                onChange={(e) => setField("description", e.target.value)}
                aria-invalid={Boolean(errors.description)}
                className="h-9 bg-background"
              />
              {errors.description && (
                <p className="text-xs text-destructive">{errors.description}</p>
              )}
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="pc-party">Paid To / Received From</Label>
              <Input
                id="pc-party"
                value={form.party}
                onChange={(e) => setField("party", e.target.value)}
                className="h-9 bg-background"
              />
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="pc-category">Category</Label>
              <Input
                id="pc-category"
                value={form.category}
                onChange={(e) => setField("category", e.target.value)}
                className="h-9 bg-background"
              />
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="pc-mode">Payment Mode</Label>
              <select
                id="pc-mode"
                value={form.paymentMode}
                onChange={(e) => setField("paymentMode", e.target.value)}
                className={inputClass}
              >
                <option value="" />
                {modeOptions.map((mode) => (
                  <option key={mode} value={mode}>
                    {mode}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="pc-ref">Reference / Receipt No.</Label>
              <Input
                id="pc-ref"
                value={form.reference}
                onChange={(e) => setField("reference", e.target.value)}
                className="h-9 bg-background"
              />
            </div>

            <div className="grid gap-1.5 sm:col-span-2 lg:col-span-4">
              <Label htmlFor="pc-notes">Notes</Label>
              <textarea
                id="pc-notes"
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
            {isEditingExisting ? "Update entry" : "Save entry"}
          </Button>
        </div>
      </form>
    </div>
  );
}

function NewPettyCashContent() {
  const { auth } = useAuth();
  const searchParams = useSearchParams();
  const orgId = auth?.activeOrgId ?? auth?.organizations[0]?.id ?? 0;
  if (!auth || !orgId) return null;
  const id = searchParams.get("id");
  return (
    <PettyCashFormInner
      key={`${orgId}:${id ?? "new"}`}
      orgId={orgId}
      initialId={id}
    />
  );
}

export default function NewPettyCashPage() {
  return (
    <React.Suspense fallback={null}>
      <NewPettyCashContent />
    </React.Suspense>
  );
}
