"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import { useApp } from "@/components/AppProvider";
import { useAuth } from "@/components/AuthProvider";
import { QuotationForm } from "@/components/QuotationForm";
import { QuotationPreview } from "@/components/QuotationPreview";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  createBlankQuotation,
  loadQuotations,
  saveQuotations,
  type QuotationData,
} from "@/lib/quotation";

function QuotationEditorInner({
  orgId,
  initialId,
  initialMode,
}: {
  orgId: number;
  initialId: string | null;
  initialMode: "form" | "preview";
}) {
  const router = useRouter();
  const { notify } = useApp();

  const [draft, setDraft] = React.useState<QuotationData>(() => {
    if (initialId) {
      const existing = loadQuotations(orgId).find(
        (item) => item.id === initialId,
      );
      if (existing) return existing;
    }
    return createBlankQuotation();
  });

  const [isEditingExisting, setIsEditingExisting] = React.useState<boolean>(
    () =>
      Boolean(
        initialId && loadQuotations(orgId).some((item) => item.id === initialId),
      ),
  );
  const [activeTab, setActiveTab] = React.useState<"form" | "preview">(
    initialMode,
  );

  function handleSave(data: QuotationData) {
    const stamped: QuotationData = {
      ...data,
      updatedAt: new Date().toISOString(),
    };
    const currentList = loadQuotations(orgId);
    const exists = currentList.some((item) => item.id === stamped.id);
    const nextList = exists
      ? currentList.map((item) => (item.id === stamped.id ? stamped : item))
      : [stamped, ...currentList];

    try {
      saveQuotations(orgId, nextList);
      setDraft(stamped);
      setIsEditingExisting(true);
      notify(exists ? "Quotation updated" : "Quotation saved");
      router.replace(`/quotations/new?id=${encodeURIComponent(stamped.id)}`);
    } catch {
      notify("Couldn't save quotation in this browser", "error");
    }
  }

  function handleReset() {
    setDraft(createBlankQuotation());
    setIsEditingExisting(false);
    router.replace("/quotations/new");
  }

  return (
    <div className="page">
      <header className="no-print mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Quotations</p>
          <h1
            className="text-[clamp(30px,3.6vw,40px)] leading-[1.05] font-normal tracking-[-0.01em]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            {isEditingExisting ? "Edit Quotation" : "New Quotation"}
          </h1>
        </div>

        <Button type="button" variant="outline" size="sm" asChild>
          <Link href="/quotations">
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            All quotations
          </Link>
        </Button>
      </header>

      <Tabs
        value={activeTab}
        onValueChange={(next) => setActiveTab(next as "form" | "preview")}
        className="flex min-w-0 flex-1 flex-col gap-4"
      >
        <TabsList className="no-print w-full justify-start sm:w-fit">
          <TabsTrigger value="form" className="px-4">
            Quotation form
          </TabsTrigger>
          <TabsTrigger value="preview" className="px-4">
            Preview &amp; Print
          </TabsTrigger>
        </TabsList>

        <TabsContent value="form" className="w-full min-w-0 flex-1">
          <QuotationForm
            value={draft}
            isEditingExisting={isEditingExisting}
            onChange={setDraft}
            onSave={handleSave}
            onPreview={() => setActiveTab("preview")}
            onReset={handleReset}
          />
        </TabsContent>

        <TabsContent value="preview" className="w-full min-w-0 flex-1">
          <QuotationPreview
            data={draft}
            onBackToEdit={() => setActiveTab("form")}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function QuotationNewContent() {
  const { auth } = useAuth();
  const searchParams = useSearchParams();
  const orgId = auth?.activeOrgId ?? auth?.organizations[0]?.id ?? 0;
  if (!auth || !orgId) return null;

  const id = searchParams.get("id");
  const mode = searchParams.get("mode") === "preview" ? "preview" : "form";

  return (
    <QuotationEditorInner
      key={`${orgId}:${id ?? "new"}:${mode}`}
      orgId={orgId}
      initialId={id}
      initialMode={mode}
    />
  );
}

export default function NewQuotationPage() {
  return (
    <React.Suspense fallback={null}>
      <QuotationNewContent />
    </React.Suspense>
  );
}
