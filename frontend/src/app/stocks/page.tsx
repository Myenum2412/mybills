"use client";

import { PackageIcon } from "lucide-react";

import Stats07 from "@/components/stats-07";

export default function StocksPage() {
  return (
    <div className="page">
      <header className="page-head">
        <div>
          <p className="eyebrow">Inventory</p>
          <h1>Stocks</h1>
          <p className="page-sub">
            Monitor product quantities, low-stock alerts, and inventory value.
          </p>
        </div>
      </header>

      <Stats07
        ariaLabel="Stock statistics"
        items={[
          { name: "Total items", percent: 0, value: "0", detail: "No SKUs yet", fill: "var(--chart-1)" },
          { name: "In stock", percent: 0, value: "0", detail: "Available now", fill: "var(--chart-2)" },
          { name: "Low stock", percent: 0, value: "0", detail: "Reorder soon", fill: "var(--chart-3)" },
          { name: "Out of stock", percent: 0, value: "0", detail: "Nothing depleted", fill: "var(--destructive)" },
        ]}
      />

      <section className="card empty-state flex-1">
        <div className="empty-icon">
          <PackageIcon className="size-5" />
        </div>
        <h3>No stocks module yet</h3>
        <p>
          Inventory items, stock levels, and reorder tracking will live here
          once connected to the backend.
        </p>
      </section>
    </div>
  );
}
