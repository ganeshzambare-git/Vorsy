"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Briefcase,
  Compass,
  FileText,
  FolderCheck,
  LayoutDashboard,
  Settings,
  Shield,
  Sparkles,
  Users,
  Wallet,
} from "lucide-react";

import { ROLE_NAV_ITEMS } from "@/config/navigation";
import { cn } from "@/lib/utils";
import { useUiStore } from "@/stores/use-ui-store";
import type { NavItem, UserRole } from "@/types";

const ICONS: Record<NavItem["icon"], React.ComponentType<{ className?: string }>> = {
  compass: Compass,
  briefcase: Briefcase,
  "file-text": FileText,
  wallet: Wallet,
  shield: Shield,
  users: Users,
  "folder-check": FolderCheck,
  settings: Settings,
  "layout-dashboard": LayoutDashboard,
  sparkles: Sparkles,
};

export function Sidebar({ role }: { role: Exclude<UserRole, "public"> }) {
  const pathname = usePathname();
  const mobileSidebarOpen = useUiStore((s) => s.mobileSidebarOpen);
  const setMobileSidebarOpen = useUiStore((s) => s.setMobileSidebarOpen);
  const items = ROLE_NAV_ITEMS[role];

  return (
    <>
      {mobileSidebarOpen ? (
        <div
          aria-hidden="true"
          onClick={() => setMobileSidebarOpen(false)}
          className="fixed inset-0 z-30 bg-brand-primary/50 lg:hidden"
        />
      ) : null}

      <aside
        aria-label={`${role} workspace navigation`}
        className={cn(
          "fixed inset-y-16 left-0 z-40 w-64 border-r border-border bg-white transition-transform lg:static lg:inset-auto lg:translate-x-0",
          mobileSidebarOpen ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="flex h-full flex-col justify-between p-4">
          <nav className="space-y-1">
            <p className="px-3 pb-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              {role} workspace
            </p>
            {items.map((item) => {
              const Icon = ICONS[item.icon];
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileSidebarOpen(false)}
                  className={cn(
                    "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-accent",
                    active
                      ? "bg-brand-primary text-white"
                      : "text-brand-secondary hover:bg-brand-surface hover:text-brand-primary",
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="rounded-md border border-border bg-brand-surface p-3 text-xs text-muted-foreground">
            <p className="font-semibold text-brand-primary">Backend RBAC Enforced</p>
            <p className="mt-1">
              Workspace navigation reflects your role; all API actions are authorized server-side.
            </p>
          </div>
        </div>
      </aside>
    </>
  );
}
