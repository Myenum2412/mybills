"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";

import { AppSidebar } from "@/components/app-sidebar";
import { useAuth } from "@/components/AuthProvider";
import { IconWallet } from "@/components/Icons";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Separator } from "@/components/ui/separator";
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";

function AuthSplash({ message }: { message: string }) {
  return (
    <div className="auth-splash" role="status" aria-live="polite">
      <div className="auth-splash-inner">
        <span className="auth-splash-mark">
          <IconWallet width={22} height={22} />
        </span>
        <span className="auth-splash-name">MyBills</span>
        <span className="auth-splash-msg">{message}</span>
      </div>
    </div>
  );
}

function sectionName(pathname: string): string {
  if (pathname.startsWith("/invoices/new")) return "Add a bill";
  if (pathname.startsWith("/invoices/")) return "Invoice details";
  if (pathname.startsWith("/invoices")) return "Invoice";
  if (pathname.startsWith("/customers/view")) return "Customer details";
  if (pathname.startsWith("/customers/new")) return "Customer form";
  if (pathname.startsWith("/customers")) return "Customers";
  if (pathname.startsWith("/quotations/view")) return "Quotation details";
  if (pathname.startsWith("/quotations/new")) return "Quotation form";
  if (pathname.startsWith("/quotations")) return "Quotations";
  if (pathname.startsWith("/stocks/view")) return "Stock details";
  if (pathname.startsWith("/stocks/new")) return "Stock form";
  if (pathname.startsWith("/stocks")) return "Stocks";
  if (pathname.startsWith("/petty-cash/view")) return "Voucher details";
  if (pathname.startsWith("/petty-cash/new")) return "Petty cash form";
  if (pathname.startsWith("/petty-cash")) return "Petty Cash";
  if (pathname.startsWith("/reports/view")) return "Report details";
  if (pathname.startsWith("/reports")) return "Reports";
  if (pathname.startsWith("/settings")) return "Settings";
  if (pathname.startsWith("/profile")) return "Profile";
  if (pathname.startsWith("/users/view")) return "User details";
  if (pathname.startsWith("/users")) return "Users";
  if (pathname.startsWith("/dashboard")) return "Dashboard";
  return "Workspace";
}

const AUTH_ROUTES = [
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
  "/verify-email",
  "/verify-otp",
  "/two-factor",
];

export default function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { status } = useAuth();

  const isAuthPage = AUTH_ROUTES.some((route) => pathname.startsWith(route));

  useEffect(() => {
    if (status === "loading") return;

    if (isAuthPage) {
      if (status === "authenticated" && !pathname.startsWith("/verify-email")) {
        router.replace("/dashboard");
      }
      return;
    }

    if (status === "unauthenticated") {
      router.replace("/login");
      return;
    }

    if (pathname === "/") {
      router.replace("/dashboard");
    }
  }, [status, isAuthPage, pathname, router]);

  if (status === "loading") {
    return <AuthSplash message="Checking your session…" />;
  }

  // All authentication pages share the standalone split-screen layout.
  if (isAuthPage) {
    return status === "authenticated" && !pathname.startsWith("/verify-email") ? (
      <AuthSplash message="Taking you to your dashboard…" />
    ) : (
      <>{children}</>
    );
  }

  if (status === "unauthenticated") {
    return <AuthSplash message="Redirecting to sign in…" />;
  }

  if (pathname === "/") {
    return <AuthSplash message="Opening your dashboard…" />;
  }

  const section = sectionName(pathname);
  const isFullBleed = pathname.startsWith("/profile");

  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset className="min-h-svh w-full min-w-0 flex-1 overflow-x-clip bg-transparent">
        <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center gap-2 border-b border-border/70 bg-background/80 px-4 backdrop-blur transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-12">
          <SidebarTrigger className="-ml-1" />
          <Separator
            orientation="vertical"
            className="mr-1 data-vertical:h-4 data-vertical:self-auto"
          />
          <Breadcrumb>
            <BreadcrumbList>
              <BreadcrumbItem className="hidden md:block">
                <BreadcrumbLink asChild>
                  <Link href="/dashboard">MyBills</Link>
                </BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator className="hidden md:block" />
              <BreadcrumbItem>
                <BreadcrumbPage>{section}</BreadcrumbPage>
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
        </header>
        {isFullBleed ? (
          <div className="flex min-h-[calc(100svh-3.5rem)] w-full flex-1 flex-col group-has-data-[collapsible=icon]/sidebar-wrapper:min-h-[calc(100svh-3rem)]">
            {children}
          </div>
        ) : (
          <div className="app-main">{children}</div>
        )}
      </SidebarInset>
    </SidebarProvider>
  );
}
