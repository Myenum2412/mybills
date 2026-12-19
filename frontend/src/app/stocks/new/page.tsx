"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ImagePlus, RotateCcw, Save, Trash2 } from "lucide-react";

import { useApp } from "@/components/AppProvider";
import { useAuth } from "@/components/AuthProvider";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getDropdownOptions } from "@/lib/dropdown-options";
import { formatMoney, initials } from "@/lib/format";
import {
  createBlankStockItem,
  getStockStatus,
  getStockValue,
  loadStockItems,
  saveStockItems,
  validateStockItem,
  type StockItemData,
} from "@/lib/stocks";

const inputClass =
  "h-9 w-full rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40";
const textareaClass =
  "w-full resize-y rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40";

function StockFormInner({
  orgId,
  initialId,
}: {
  orgId: number;
  initialId: string | null;
}) {
  const router = useRouter();
  const { notify } = useApp();
  const [form, setForm] = React.useState<StockItemData>(() => {
    if (initialId) {
      const found = loadStockItems(orgId).find((item) => item.id === initialId);
      if (found) return found;
    }
    return createBlankStockItem();
  });
  const [isEditingExisting, setIsEditingExisting] = React.useState(() =>
    Boolean(initialId && loadStockItems(orgId).some((i) => i.id === initialId)),
  );
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [imageError, setImageError] = React.useState<string | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const stockValue = getStockValue(form);
  const status = getStockStatus(form);
  const unitOptions = React.useMemo(
    () => getDropdownOptions(orgId, "stockUnits"),
    [orgId],
  );

  function handleImageSelect(event: React.ChangeEvent<HTMLInputElement>) {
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
          setField("imageDataUrl", result);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const compressed = canvas.toDataURL("image/jpeg", 0.84);
        setField("imageDataUrl", compressed);
      };
      img.onerror = () => {
        setImageError("Unsupported or corrupted image file.");
      };
      img.src = result;
    };
    reader.onerror = () => setImageError("Could not read image file.");
    reader.readAsDataURL(file);
  }

  function setField<K extends keyof StockItemData>(
    key: K,
    value: StockItemData[K],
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
    const validation = validateStockItem(form);
    if (Object.keys(validation).length > 0) {
      setErrors(validation);
      return;
    }
    const stamped: StockItemData = {
      ...form,
      itemName: form.itemName.trim(),
      sku: form.sku.trim(),
      category: form.category.trim(),
      brand: form.brand.trim(),
      location: form.location.trim(),
      notes: form.notes.trim(),
      updatedAt: new Date().toISOString(),
    };
    const list = loadStockItems(orgId);
    const exists = list.some((item) => item.id === stamped.id);
    const next = exists
      ? list.map((item) => (item.id === stamped.id ? stamped : item))
      : [stamped, ...list];

    try {
      saveStockItems(orgId, next);
      notify(exists ? "Stock item updated" : "Stock item saved");
      router.push("/stocks");
    } catch {
      notify("Couldn't save stock item in this browser", "error");
    }
  }

  function handleReset() {
    setForm(createBlankStockItem());
    setIsEditingExisting(false);
    setErrors({});
    router.replace("/stocks/new");
  }

  return (
    <div className="page">
      <header className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Stocks</p>
          <h1
            className="text-[clamp(30px,3.6vw,40px)] leading-[1.05] font-normal tracking-[-0.01em]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            {isEditingExisting ? "Edit Stock Item" : "New Stock Item"}
          </h1>
        </div>
        <Button type="button" variant="outline" size="sm" asChild>
          <Link href="/stocks">
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            All stocks
          </Link>
        </Button>
      </header>

      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        <section className="rounded-lg border border-border bg-card">
          <div className="border-b border-border px-5 py-3.5">
            <h2 className="text-sm font-semibold text-foreground">
              Product Image
            </h2>
          </div>
          <div className="p-5">
            <div className="flex flex-wrap items-center gap-4">
              <Avatar className="size-20 shrink-0 rounded-xl border border-border after:hidden">
                {form.imageDataUrl ? (
                  <AvatarImage
                    src={form.imageDataUrl}
                    alt={form.itemName || "Stock item preview"}
                    className="rounded-xl object-cover"
                  />
                ) : null}
                <AvatarFallback className="rounded-xl bg-[var(--surface-2)] text-lg font-semibold text-foreground">
                  {initials(form.itemName || "ST")}
                </AvatarFallback>
              </Avatar>

              <div className="min-w-0 flex-1 space-y-2">
                <div>
                  <Label htmlFor="st-image" className="text-sm font-medium">
                    Upload Product Photo
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    PNG, JPG, or WebP up to 5 MB. Shown in the Product Image
                    column of the Stocks table and on the Stock Details page.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={fileInputRef}
                    id="st-image"
                    type="file"
                    accept="image/*"
                    onChange={handleImageSelect}
                    className="sr-only"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <ImagePlus className="size-3.5" aria-hidden="true" />
                    {form.imageDataUrl ? "Change image" : "Upload image"}
                  </Button>
                  {form.imageDataUrl && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setField("imageDataUrl", "");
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
          </div>
        </section>

        <section className="rounded-lg border border-border bg-card">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-3.5">
            <h2 className="text-sm font-semibold text-foreground">
              Item Details
            </h2>
            <div className="flex items-center gap-3 text-sm">
              <span className="text-muted-foreground">
                Stock value:{" "}
                <strong className="tabular-nums text-foreground">
                  {formatMoney(stockValue)}
                </strong>
              </span>
              <Badge
                variant={
                  status === "In stock"
                    ? "default"
                    : status === "Low stock"
                      ? "secondary"
                      : "destructive"
                }
              >
                {status}
              </Badge>
            </div>
          </div>

          <div className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
            <div className="grid gap-1.5 sm:col-span-2">
              <Label htmlFor="st-name">
                Item Name <span className="text-destructive">*</span>
              </Label>
              <Input
                id="st-name"
                value={form.itemName}
                onChange={(e) => setField("itemName", e.target.value)}
                aria-invalid={Boolean(errors.itemName)}
                className="h-9 bg-background"
              />
              {errors.itemName && (
                <p className="text-xs text-destructive">{errors.itemName}</p>
              )}
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="st-sku">SKU / Item Code</Label>
              <Input
                id="st-sku"
                value={form.sku}
                onChange={(e) => setField("sku", e.target.value)}
                className="h-9 bg-background"
              />
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="st-unit">Unit</Label>
              <select
                id="st-unit"
                value={form.unit}
                onChange={(e) => setField("unit", e.target.value)}
                className={inputClass}
              >
                <option value="" />
                {unitOptions.map((unit) => (
                  <option key={unit} value={unit}>
                    {unit}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="st-category">Category</Label>
              <Input
                id="st-category"
                value={form.category}
                onChange={(e) => setField("category", e.target.value)}
                className="h-9 bg-background"
              />
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="st-brand">Brand / Supplier</Label>
              <Input
                id="st-brand"
                value={form.brand}
                onChange={(e) => setField("brand", e.target.value)}
                className="h-9 bg-background"
              />
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="st-qty">
                Quantity <span className="text-destructive">*</span>
              </Label>
              <Input
                id="st-qty"
                type="number"
                min="0"
                step="any"
                value={form.quantity}
                onChange={(e) => setField("quantity", e.target.value)}
                aria-invalid={Boolean(errors.quantity)}
                className="h-9 bg-background tabular-nums"
              />
              {errors.quantity && (
                <p className="text-xs text-destructive">{errors.quantity}</p>
              )}
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="st-reorder">Reorder Level</Label>
              <Input
                id="st-reorder"
                type="number"
                min="0"
                step="any"
                value={form.reorderLevel}
                onChange={(e) => setField("reorderLevel", e.target.value)}
                aria-invalid={Boolean(errors.reorderLevel)}
                className="h-9 bg-background tabular-nums"
              />
              {errors.reorderLevel && (
                <p className="text-xs text-destructive">{errors.reorderLevel}</p>
              )}
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="st-purchase">Purchase Rate (₹)</Label>
              <Input
                id="st-purchase"
                type="number"
                min="0"
                step="any"
                value={form.purchaseRate}
                onChange={(e) => setField("purchaseRate", e.target.value)}
                aria-invalid={Boolean(errors.purchaseRate)}
                className="h-9 bg-background tabular-nums"
              />
              {errors.purchaseRate && (
                <p className="text-xs text-destructive">{errors.purchaseRate}</p>
              )}
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="st-selling">Selling Rate (₹)</Label>
              <Input
                id="st-selling"
                type="number"
                min="0"
                step="any"
                value={form.sellingRate}
                onChange={(e) => setField("sellingRate", e.target.value)}
                aria-invalid={Boolean(errors.sellingRate)}
                className="h-9 bg-background tabular-nums"
              />
              {errors.sellingRate && (
                <p className="text-xs text-destructive">{errors.sellingRate}</p>
              )}
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="st-gst">GST Percentage (%)</Label>
              <Input
                id="st-gst"
                type="number"
                min="0"
                max="100"
                step="any"
                value={form.gstPercentage}
                onChange={(e) => setField("gstPercentage", e.target.value)}
                aria-invalid={Boolean(errors.gstPercentage)}
                className="h-9 bg-background tabular-nums"
              />
              {errors.gstPercentage && (
                <p className="text-xs text-destructive">{errors.gstPercentage}</p>
              )}
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="st-location">Warehouse / Location</Label>
              <Input
                id="st-location"
                value={form.location}
                onChange={(e) => setField("location", e.target.value)}
                className="h-9 bg-background"
              />
            </div>

            <div className="grid gap-1.5 sm:col-span-2 lg:col-span-4">
              <Label htmlFor="st-notes">Notes</Label>
              <textarea
                id="st-notes"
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
            {isEditingExisting ? "Update item" : "Save item"}
          </Button>
        </div>
      </form>
    </div>
  );
}

function NewStockContent() {
  const { auth } = useAuth();
  const searchParams = useSearchParams();
  const orgId = auth?.activeOrgId ?? auth?.organizations[0]?.id ?? 0;
  if (!auth || !orgId) return null;
  const id = searchParams.get("id");
  return (
    <StockFormInner key={`${orgId}:${id ?? "new"}`} orgId={orgId} initialId={id} />
  );
}

export default function NewStockPage() {
  return (
    <React.Suspense fallback={null}>
      <NewStockContent />
    </React.Suspense>
  );
}
