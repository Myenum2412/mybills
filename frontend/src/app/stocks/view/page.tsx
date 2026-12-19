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
import { formatMoney, initials } from "@/lib/format";
import {
  getStockStatus,
  getStockValue,
  loadStockItems,
  type StockStatus,
} from "@/lib/stocks";

const statusVariant: Record<StockStatus, "default" | "secondary" | "destructive"> = {
  "In stock": "default",
  "Low stock": "secondary",
  "Out of stock": "destructive",
};

function StockViewInner({ orgId }: { orgId: number }) {
  const params = useSearchParams();
  const id = params.get("id") ?? "";
  const item = React.useMemo(
    () => loadStockItems(orgId).find((entry) => entry.id === id) ?? null,
    [orgId, id],
  );

  if (!item) {
    return (
      <ViewRecordLayout
        eyebrow="Stock Item"
        title="Item not found"
        backHref="/stocks"
        backLabel="All stocks"
      >
        <div className="rounded-lg border border-border bg-card p-8 text-center">
          <p className="text-sm text-muted-foreground">
            This stock item could not be found.
          </p>
          <Button size="sm" className="mt-4" asChild>
            <Link href="/stocks">Back to stocks</Link>
          </Button>
        </div>
      </ViewRecordLayout>
    );
  }

  const status = getStockStatus(item);
  const totalValue = getStockValue(item);

  return (
    <ViewRecordLayout
      eyebrow="Stock Details"
      title={item.itemName}
      subtitle={[item.sku, item.brand, item.category].filter(Boolean).join(" · ")}
      backHref="/stocks"
      backLabel="All stocks"
      badge={<Badge variant={statusVariant[status]}>{status}</Badge>}
      actions={
        <Button size="sm" asChild>
          <Link href={`/stocks/new?id=${encodeURIComponent(item.id)}`}>
            <Pencil className="size-3.5" aria-hidden="true" />
            Edit item
          </Link>
        </Button>
      }
    >
      <section className="flex flex-wrap items-center gap-5 rounded-lg border border-border bg-card p-5 shadow-[var(--shadow-card)]">
        <Avatar className="size-24 shrink-0 rounded-xl border border-border">
          {item.imageDataUrl ? (
            <AvatarImage
              src={item.imageDataUrl}
              alt={item.itemName}
              className="rounded-xl object-cover"
            />
          ) : null}
          <AvatarFallback className="rounded-xl bg-[var(--surface-2)] text-2xl font-semibold text-foreground">
            {initials(item.itemName || "ST")}
          </AvatarFallback>
        </Avatar>
        <div className="min-w-0 flex-1 space-y-1">
          <p className="text-xs font-medium uppercase tracking-[0.06em] text-muted-foreground">
            Product Image
          </p>
          <p className="text-lg font-semibold text-foreground break-words">
            {item.itemName}
          </p>
          <p className="text-sm text-muted-foreground">
            {[item.brand, item.category, item.sku].filter(Boolean).join(" · ") || "No SKU or brand specified"}
          </p>
        </div>
      </section>

      <DetailSection title="Inventory Summary">
        <DetailItem label="Item Name" value={item.itemName} />
        <DetailItem label="SKU / Code" value={item.sku} mono />
        <DetailItem label="Brand / Make" value={item.brand} />
        <DetailItem label="Category" value={item.category} />
        <DetailItem label="Quantity" value={`${item.quantity || "0"} ${item.unit}`} />
        <DetailItem label="Reorder Level" value={item.reorderLevel} />
        <DetailItem label="Storage Location" value={item.location} />
        <DetailItem label="Status" value={status} />
      </DetailSection>

      <DetailSection title="Pricing & Valuation">
        <DetailItem
          label="Purchase Rate"
          value={item.purchaseRate ? formatMoney(Number(item.purchaseRate)) : ""}
        />
        <DetailItem
          label="Selling Rate"
          value={item.sellingRate ? formatMoney(Number(item.sellingRate)) : ""}
        />
        <DetailItem
          label="GST Percentage"
          value={item.gstPercentage ? `${item.gstPercentage}%` : ""}
        />
        <DetailItem label="Total Stock Value" value={formatMoney(totalValue)} />
      </DetailSection>

      <DetailSection title="Notes" className="flex-1">
        <DetailItem label="Notes" value={item.notes} fullWidth />
      </DetailSection>
    </ViewRecordLayout>
  );
}

function StockViewContent() {
  const { auth } = useAuth();
  const orgId = auth?.activeOrgId ?? auth?.organizations[0]?.id ?? 0;
  if (!auth || !orgId) return null;
  return <StockViewInner key={orgId} orgId={orgId} />;
}

export default function StockViewPage() {
  return (
    <React.Suspense fallback={null}>
      <StockViewContent />
    </React.Suspense>
  );
}
