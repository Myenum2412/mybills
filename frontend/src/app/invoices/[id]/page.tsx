"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { CheckCircle2, Circle, Pencil } from "lucide-react";

import { useApp } from "@/components/AppProvider";
import {
  DetailItem,
  DetailSection,
  ViewRecordLayout,
} from "@/components/ViewRecordLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { api, getErrorMessage } from "@/lib/api";
import { formatDate, formatMoney, relativeDueText, statusLabel } from "@/lib/format";
import type { Bill } from "@/lib/types";

const statusVariant: Record<
  Bill["status"],
  "default" | "secondary" | "destructive"
> = {
  paid: "default",
  pending: "secondary",
  overdue: "destructive",
};

export default function InvoiceViewPage() {
  const params = useParams<{ id: string }>();
  const billId = Number(params.id);
  const { version, setPaid } = useApp();

  const validId = Number.isFinite(billId) && billId > 0;
  const [bill, setBill] = React.useState<Bill | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(validId);

  React.useEffect(() => {
    if (!validId) return;
    let cancelled = false;
    api
      .getBill(billId)
      .then((data) => {
        if (!cancelled) {
          setBill(data);
          setError(null);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(getErrorMessage(err));
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [billId, validId, version]);

  if (loading) {
    return (
      <div className="page flex flex-1 items-center justify-center text-sm text-muted-foreground">
        Loading invoice…
      </div>
    );
  }

  if (!validId || error || !bill) {
    return (
      <ViewRecordLayout
        eyebrow="Invoice"
        title="Invoice not found"
        backHref="/invoices"
        backLabel="All invoices"
      >
        <div className="rounded-lg border border-border bg-card p-8 text-center">
          <p className="text-sm text-muted-foreground">
            {!validId
              ? "Invalid invoice ID."
              : (error ?? "This invoice could not be loaded.")}
          </p>
          <Button size="sm" className="mt-4" asChild>
            <Link href="/invoices">Back to invoices</Link>
          </Button>
        </div>
      </ViewRecordLayout>
    );
  }

  const isPaid = bill.status === "paid";

  return (
    <ViewRecordLayout
      eyebrow="Invoice Details"
      title={bill.title}
      subtitle={`${bill.vendor || bill.category} · ${relativeDueText(bill)}`}
      backHref="/invoices"
      backLabel="All invoices"
      badge={<Badge variant={statusVariant[bill.status]}>{statusLabel(bill.status)}</Badge>}
      actions={
        <>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void setPaid(bill, !isPaid)}
          >
            {isPaid ? (
              <Circle className="size-3.5" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="size-3.5" aria-hidden="true" />
            )}
            {isPaid ? "Mark unpaid" : "Mark paid"}
          </Button>
          <Button size="sm" asChild>
            <Link href={`/invoices/new?id=${bill.id}`}>
              <Pencil className="size-3.5" aria-hidden="true" />
              Edit invoice
            </Link>
          </Button>
        </>
      }
    >
      <DetailSection title="Summary">
        <DetailItem label="Invoice ID" value={`#${bill.id}`} mono />
        <DetailItem label="Vendor / Party" value={bill.vendor} />
        <DetailItem label="Amount" value={formatMoney(bill.amount)} />
        <DetailItem label="Category" value={bill.category} />
        <DetailItem label="Due Date" value={formatDate(bill.dueDate)} />
        <DetailItem label="Status" value={statusLabel(bill.status)} />
        <DetailItem
          label="Paid At"
          value={
            bill.paidAt
              ? new Date(bill.paidAt).toLocaleString("en-IN", {
                  dateStyle: "medium",
                  timeStyle: "short",
                })
              : ""
          }
        />
        <DetailItem
          label="Created"
          value={new Date(bill.createdAt).toLocaleString("en-IN", {
            dateStyle: "medium",
            timeStyle: "short",
          })}
        />
        <DetailItem
          label="Last Updated"
          value={new Date(bill.updatedAt).toLocaleString("en-IN", {
            dateStyle: "medium",
            timeStyle: "short",
          })}
        />
      </DetailSection>

      <DetailSection title="Notes & Additional Information" className="flex-1">
        <DetailItem label="Notes" value={bill.notes} fullWidth />
      </DetailSection>
    </ViewRecordLayout>
  );
}
