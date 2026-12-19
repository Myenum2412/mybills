"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Pencil } from "lucide-react";

import { useAuth } from "@/components/AuthProvider";
import { QuotationPreview } from "@/components/QuotationPreview";
import { Button } from "@/components/ui/button";
import { loadQuotations } from "@/lib/quotation";

function QuotationViewInner({ orgId }: { orgId: number }) {
  const router = useRouter();
  const params = useSearchParams();
  const id = params.get("id") ?? "";
  const quotation = React.useMemo(
    () => loadQuotations(orgId).find((item) => item.id === id) ?? null,
    [orgId, id],
  );

  if (!quotation) {
    return (
      <div className="page flex flex-1 flex-col">
        <header className="mb-5 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow">Quotations</p>
            <h1
              className="text-[clamp(28px,3.6vw,40px)] leading-[1.05] font-normal tracking-[-0.01em]"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Quotation not found
            </h1>
          </div>
          <Button size="sm" variant="outline" asChild>
            <Link href="/quotations">
              <ArrowLeft className="size-3.5" aria-hidden="true" />
              All quotations
            </Link>
          </Button>
        </header>
        <div className="rounded-lg border border-border bg-card p-8 text-center">
          <p className="text-sm text-muted-foreground">
            This quotation could not be found.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="page flex min-h-[calc(100svh-5.5rem)] w-full flex-1 flex-col">
      <header className="no-print mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Quotation View</p>
          <h1
            className="text-[clamp(28px,3.6vw,40px)] leading-[1.05] font-normal tracking-[-0.01em]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            {quotation.quotationNumber}
          </h1>
          <p className="page-sub">
            {[quotation.customerName, quotation.projectName]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" asChild>
            <Link href="/quotations">
              <ArrowLeft className="size-3.5" aria-hidden="true" />
              All quotations
            </Link>
          </Button>
          <Button size="sm" asChild>
            <Link href={`/quotations/new?id=${encodeURIComponent(quotation.id)}`}>
              <Pencil className="size-3.5" aria-hidden="true" />
              Edit quotation
            </Link>
          </Button>
        </div>
      </header>

      <div className="w-full min-w-0 flex-1">
        <QuotationPreview
          data={quotation}
          onBackToEdit={() =>
            router.push(`/quotations/new?id=${encodeURIComponent(quotation.id)}`)
          }
        />
      </div>
    </div>
  );
}

function QuotationViewContent() {
  const { auth } = useAuth();
  const orgId = auth?.activeOrgId ?? auth?.organizations[0]?.id ?? 0;
  if (!auth || !orgId) return null;
  return <QuotationViewInner key={orgId} orgId={orgId} />;
}

export default function QuotationViewPage() {
  return (
    <React.Suspense fallback={null}>
      <QuotationViewContent />
    </React.Suspense>
  );
}
