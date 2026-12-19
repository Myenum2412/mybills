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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatMoney } from "@/lib/format";
import { getPettyCashAmount, loadPettyCashEntries } from "@/lib/petty-cash";

function PettyCashViewInner({ orgId }: { orgId: number }) {
  const params = useSearchParams();
  const id = params.get("id") ?? "";
  const entry = React.useMemo(
    () => loadPettyCashEntries(orgId).find((item) => item.id === id) ?? null,
    [orgId, id],
  );

  if (!entry) {
    return (
      <ViewRecordLayout
        eyebrow="Petty Cash"
        title="Entry not found"
        backHref="/petty-cash"
        backLabel="All entries"
      >
        <div className="rounded-lg border border-border bg-card p-8 text-center">
          <p className="text-sm text-muted-foreground">
            This petty cash voucher could not be found.
          </p>
          <Button size="sm" className="mt-4" asChild>
            <Link href="/petty-cash">Back to petty cash</Link>
          </Button>
        </div>
      </ViewRecordLayout>
    );
  }

  const amount = getPettyCashAmount(entry);

  return (
    <ViewRecordLayout
      eyebrow="Petty Cash Voucher"
      title={entry.voucherNumber}
      subtitle={`${entry.date} · ${entry.description}`}
      backHref="/petty-cash"
      backLabel="All entries"
      badge={
        <Badge variant={entry.type === "Cash In" ? "default" : "secondary"}>
          {entry.type}
        </Badge>
      }
      actions={
        <Button size="sm" asChild>
          <Link href={`/petty-cash/new?id=${encodeURIComponent(entry.id)}`}>
            <Pencil className="size-3.5" aria-hidden="true" />
            Edit entry
          </Link>
        </Button>
      }
    >
      <DetailSection title="Voucher Details">
        <DetailItem label="Voucher Number" value={entry.voucherNumber} mono />
        <DetailItem label="Date" value={entry.date} />
        <DetailItem label="Type" value={entry.type} />
        <DetailItem
          label="Amount"
          value={`${entry.type === "Cash Out" ? "−" : "+"}${formatMoney(amount)}`}
        />
        <DetailItem label="Category" value={entry.category} />
        <DetailItem label="Party / Paid To" value={entry.party} />
        <DetailItem label="Payment Mode" value={entry.paymentMode} />
        <DetailItem label="Reference No." value={entry.reference} mono />
      </DetailSection>

      <DetailSection title="Description & Notes" className="flex-1">
        <DetailItem label="Description" value={entry.description} fullWidth />
        <DetailItem label="Notes" value={entry.notes} fullWidth />
      </DetailSection>
    </ViewRecordLayout>
  );
}

function PettyCashViewContent() {
  const { auth } = useAuth();
  const orgId = auth?.activeOrgId ?? auth?.organizations[0]?.id ?? 0;
  if (!auth || !orgId) return null;
  return <PettyCashViewInner key={orgId} orgId={orgId} />;
}

export default function PettyCashViewPage() {
  return (
    <React.Suspense fallback={null}>
      <PettyCashViewContent />
    </React.Suspense>
  );
}
