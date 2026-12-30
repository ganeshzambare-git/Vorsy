"use client";

import * as React from "react";

import { Footer } from "@/components/layout/footer";
import { Header } from "@/components/layout/header";
import { Sidebar } from "@/components/layout/sidebar";
import { rehydrateSession } from "@/lib/apiclient";
import type { UserRole } from "@/types";

export interface DashboardShellProps {
  role: Exclude<UserRole, "public">;
  children: React.ReactNode;
}

export function DashboardShell({ role, children }: DashboardShellProps) {
  React.useEffect(() => {
    void rehydrateSession();
  }, []);

  return (
    <div className="flex min-h-screen flex-col bg-vorksy-cream text-black">
      <Header role={role} showSidebarToggle />
      <div className="flex flex-1">
        <Sidebar role={role} />
        <main className="flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
      <Footer />
    </div>
  );
}
