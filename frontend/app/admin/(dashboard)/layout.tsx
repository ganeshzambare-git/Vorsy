import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type * as React from "react";

import { DashboardShell } from "@/components/layout/dashboard-shell";
import { AUTH_ROLE_COOKIE, AUTH_SESSION_COOKIE, parseUserRole } from "@/lib/auth";

export default async function AdminDashboardLayout({ children }: { children: React.ReactNode }) {
  const cookieStore = await cookies();
  const session = cookieStore.get(AUTH_SESSION_COOKIE)?.value;
  const role = parseUserRole(cookieStore.get(AUTH_ROLE_COOKIE)?.value);

  if (!session || role !== "admin") {
    redirect("/login?next=/admin");
  }

  return <DashboardShell role="admin">{children}</DashboardShell>;
}
