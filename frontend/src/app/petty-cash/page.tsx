"use client";

import { WalletIcon } from "lucide-react";

import Stats07 from "@/components/stats-07";

export default function PettyCashPage() {
  return (
    <div className="page">
      <header className="page-head">
        <div>
          <p className="eyebrow">Finance</p>
          <h1>Petty Cash</h1>
          <p className="page-sub">
            Track small daily cash inflows, expenses, and on-hand balance.
          </p>
        </div>
      </header>

      <Stats07
        ariaLabel="Petty cash statistics"
        items={[
          { name: "Current balance", percent: 0, value: "₹0.00", detail: "On hand", fill: "var(--chart-1)" },
          { name: "Cash in", percent: 0, value: "₹0.00", detail: "0 deposits", fill: "var(--chart-2)" },
          { name: "Cash out", percent: 0, value: "₹0.00", detail: "0 expenses", fill: "var(--chart-3)" },
          { name: "Entries", percent: 0, value: "0", detail: "No vouchers yet", fill: "var(--chart-4)" },
        ]}
      />

      <section className="card empty-state flex-1">
        <div className="empty-icon">
          <WalletIcon className="size-5" />
        </div>
        <h3>No petty cash module yet</h3>
        <p>
          Cash vouchers, reimbursements, and daily register balances will live
          here once connected to the backend.
        </p>
      </section>
    </div>
  );
}
