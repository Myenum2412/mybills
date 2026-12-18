"use client";

import Link from "next/link";

import { IconCheck, IconClock, IconWallet } from "@/components/Icons";
import { LoginForm } from "@/components/login-form";

const highlights = [
  { label: "Next due", value: "Electricity · 2 days", icon: IconClock },
  { label: "Paid in Dec", value: "4 of 9 bills", icon: IconCheck },
  { label: "Month spend", value: "₹2,386.12", icon: IconWallet },
];

export default function LoginPage() {
  return (
    <div className="grid min-h-svh bg-background lg:grid-cols-2">
      <div className="flex flex-col gap-4 p-6 md:p-10">
        <div className="flex items-center justify-between gap-3">
          <Link href="/login" className="flex items-center gap-2 font-medium">
            <span className="flex size-7 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <IconWallet width={16} height={16} />
            </span>
            <span className="text-[15px] font-semibold tracking-tight text-foreground">
              MyBills
            </span>
          </Link>
          <span className="hidden text-xs text-muted-foreground sm:inline">
            Rust API · pgrust
          </span>
        </div>
        <div className="flex flex-1 items-center justify-center py-10">
          <div className="w-full max-w-sm">
            <LoginForm />
          </div>
        </div>
      </div>

      <div className="relative hidden overflow-hidden bg-[#0d2a20] lg:flex lg:flex-col lg:justify-between lg:p-12 xl:p-16">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(680px 420px at 88% 4%, rgba(22, 122, 85, 0.55), transparent 62%), radial-gradient(520px 420px at 4% 100%, rgba(180, 83, 9, 0.28), transparent 60%)",
          }}
        />

        <p className="relative flex items-center gap-2 text-xs font-medium uppercase tracking-[0.2em] text-[#9fc2ae]">
          <IconCheck width={15} height={15} />
          Personal finance, simplified
        </p>

        <div className="relative max-w-lg">
          <h2
            className="text-5xl leading-[1.04] text-[#f7f4ec] xl:text-6xl"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Know where every rupee goes.
          </h2>
          <p className="mt-6 max-w-md text-base leading-relaxed text-[#cfe4d8]/85">
            Track what&apos;s due, mark bills as paid, and see your monthly
            spending at a glance — all in one calm place.
          </p>
        </div>

        <div className="relative grid max-w-lg grid-cols-3 gap-3">
          {highlights.map(({ label, value, icon: Icon }) => (
            <div
              key={label}
              className="rounded-xl border border-white/10 bg-white/[0.06] p-3.5 backdrop-blur-sm"
            >
              <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.12em] text-[#9fc2ae]">
                <Icon width={13} height={13} />
                {label}
              </div>
              <div className="mt-2 text-sm font-medium text-[#f7f4ec]">
                {value}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
