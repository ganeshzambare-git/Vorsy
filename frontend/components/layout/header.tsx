"use client";

import Link from "next/link";
import { Menu, ShieldCheck, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { ROLE_NAV_ITEMS, SITE_CONFIG } from "@/config/navigation";
import { useUiStore } from "@/stores/use-ui-store";
import type { UserRole } from "@/types";

export interface HeaderProps {
  role?: UserRole;
  showSidebarToggle?: boolean;
}

export function Header({ role = "public", showSidebarToggle = false }: HeaderProps) {
  const mobileSidebarOpen = useUiStore((s) => s.mobileSidebarOpen);
  const toggleMobileSidebar = useUiStore((s) => s.toggleMobileSidebar);
  const navItems = ROLE_NAV_ITEMS[role];

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-brand-primary text-white">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3">
          {showSidebarToggle ? (
            <button
              type="button"
              onClick={toggleMobileSidebar}
              aria-label={mobileSidebarOpen ? "Close navigation menu" : "Open navigation menu"}
              aria-expanded={mobileSidebarOpen}
              className="rounded-md p-2 text-white hover:bg-brand-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-accent lg:hidden"
            >
              {mobileSidebarOpen ? (
                <X className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Menu className="h-5 w-5" aria-hidden="true" />
              )}
            </button>
          ) : null}

          <Link
            href="/"
            className="flex items-center gap-2 font-heading text-xl font-bold tracking-tight text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-accent"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-md bg-brand-accent text-brand-primary">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </span>
            <span>{SITE_CONFIG.name}</span>
          </Link>
        </div>

        <nav aria-label="Primary navigation" className="hidden items-center gap-6 md:flex">
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="text-sm font-medium text-white/85 transition-colors hover:text-brand-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-accent"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          {role === "public" ? (
            <>
              <Button asChild variant="ghost" size="sm" className="text-white hover:bg-brand-secondary hover:text-white">
                <Link href="/login">Sign In</Link>
              </Button>
              <Button asChild variant="accent" size="sm">
                <Link href="/register">Get Started</Link>
              </Button>
            </>
          ) : (
            <span className="rounded-full border border-brand-accent/40 bg-brand-secondary px-3 py-1 font-mono text-xs uppercase text-brand-accent">
              {role}
            </span>
          )}
        </div>
      </div>
    </header>
  );
}
