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
          "fixed inset-y-16 left-0 z-40 w-64 border-r-2 border-black bg-white transition-transform lg:static lg:inset-auto lg:translate-x-0",
          mobileSidebarOpen ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="flex h-full flex-col justify-between p-4">
          <nav className="space-y-1.5">
            <p className="px-3 pb-2 font-mono text-[11px] font-black uppercase tracking-wider text-vorksy-orange">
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
                    "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vorksy-orange",
                    active
                      ? "border-2 border-black bg-vorksy-yellow text-black shadow-brutal"
                      : "border-2 border-transparent text-neutral-800 hover:border-black/15 hover:bg-vorksy-cream hover:text-black",
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="rounded-xl border-2 border-black bg-black p-3.5 text-xs text-white shadow-brutal">
            <p className="font-heading font-black uppercase text-vorksy-lime">
              Backend RBAC Enforced
            </p>
            <p className="mt-1 text-white/80">
              Workspace navigation reflects your role; all API actions are authorized server-side.
            </p>
          </div>
        </div>
      </aside>
    </>
  );
}
