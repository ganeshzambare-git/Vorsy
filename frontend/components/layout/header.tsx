"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ArrowUpRight, LogOut, Menu, X } from "lucide-react";

import { VorksyLogo } from "@/components/shared/vorksy-logo";
import { Button } from "@/components/ui/button";
import { ROLE_NAV_ITEMS } from "@/config/navigation";
import { logoutSession } from "@/lib/apiclient";
import { APP_ROUTES } from "@/lib/routes";
import { cn } from "@/lib/utils";
import { useUiStore } from "@/stores/use-ui-store";
import type { UserRole } from "@/types";

export interface HeaderProps {
  role?: UserRole;
  showSidebarToggle?: boolean;
}

function isRouteActive(pathname: string, href: string): boolean {
  if (!pathname) return false;
  if (href === "/") return pathname === "/";
  if (href.startsWith("/#")) return false;
  return pathname === href || pathname.startsWith(`${href}/`);
}

function SignOutButton() {
  const router = useRouter();
  const [signingOut, setSigningOut] = React.useState(false);

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await logoutSession();
    } catch {
      // Clear local session state and send user to login even if cookie already expired.
    } finally {
      router.push(APP_ROUTES.login);
      router.refresh();
      setSigningOut(false);
    }
  };

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      isLoading={signingOut}
      onClick={handleSignOut}
      className="text-white hover:bg-brand-secondary hover:text-white"
    >
      <LogOut className="h-4 w-4" aria-hidden="true" />
      <span>Sign Out</span>
    </Button>
  );
}

export function Header({ role = "public", showSidebarToggle = false }: HeaderProps) {
  const pathname = usePathname() ?? "";
  const mobileSidebarOpen = useUiStore((s) => s.mobileSidebarOpen);
  const toggleMobileSidebar = useUiStore((s) => s.toggleMobileSidebar);
  const [publicMenuOpen, setPublicMenuOpen] = React.useState(false);
  const mobileToggleRef = React.useRef<HTMLButtonElement | null>(null);
  const navItems = ROLE_NAV_ITEMS[role];

  React.useEffect(() => {
    if (!publicMenuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setPublicMenuOpen(false);
        mobileToggleRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [publicMenuOpen]);

  return (
    <header className="sticky top-0 z-30 border-b-2 border-vorksy-lime/40 bg-black text-white">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:h-20 sm:px-6 lg:px-8">
        <div className="flex shrink-0 items-center gap-3">
          {showSidebarToggle ? (
            <button
              type="button"
              onClick={toggleMobileSidebar}
              aria-label={mobileSidebarOpen ? "Close navigation menu" : "Open navigation menu"}
              aria-expanded={mobileSidebarOpen}
              className="rounded-full p-2 text-white hover:bg-brand-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-accent lg:hidden"
            >
              {mobileSidebarOpen ? (
                <X className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Menu className="h-5 w-5" aria-hidden="true" />
              )}
            </button>
          ) : null}

          <Link
            href={APP_ROUTES.home}
            className="flex shrink-0 items-center rounded-md py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-accent"
          >
            <VorksyLogo variant="light" />
          </Link>
        </div>

        <nav
          aria-label="Primary navigation"
          className="hidden min-w-0 flex-1 items-center justify-center gap-3 overflow-x-auto lg:flex xl:gap-4"
        >
          {navItems.map((item) => {
            const active = isRouteActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "shrink-0 whitespace-nowrap rounded px-1.5 py-1 text-[11px] font-bold uppercase tracking-wide transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vorksy-lime xl:text-xs",
                  active
                    ? "text-vorksy-lime underline decoration-2 underline-offset-8"
                    : "text-white/90 hover:text-vorksy-yellow",
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          {role === "public" ? (
            <>
              <Button
                asChild
                variant="ghost"
                size="sm"
                className="hidden rounded-lg border border-white/25 bg-white/10 px-3.5 text-white hover:bg-vorksy-yellow hover:text-black sm:inline-flex"
              >
                <Link href={APP_ROUTES.login}>Login</Link>
              </Button>
              <Button
                asChild
                variant="default"
                size="sm"
                className="rounded-lg border-white px-3.5 font-bold shadow-none sm:px-4"
              >
                <Link href={APP_ROUTES.register}>
                  <span>Register</span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </Button>
              <button
                ref={mobileToggleRef}
                type="button"
                onClick={() => setPublicMenuOpen((prev) => !prev)}
                aria-label={publicMenuOpen ? "Close menu" : "Open menu"}
                aria-expanded={publicMenuOpen}
                className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-brand-secondary text-white hover:bg-brand-teal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-accent lg:hidden"
              >
                {publicMenuOpen ? (
                  <X className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Menu className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </>
          ) : (
            <div className="flex items-center gap-2">
              <span className="rounded-full border border-brand-accent/40 bg-brand-secondary px-3 py-1 font-mono text-xs uppercase text-brand-accent">
                {role}
              </span>
              <SignOutButton />
            </div>
          )}
        </div>
      </div>

      {role === "public" && publicMenuOpen ? (
        <div className="border-t border-brand-secondary bg-brand-secondary px-4 py-4 lg:hidden">
          <nav aria-label="Mobile public navigation" className="flex flex-col gap-1.5">
            {navItems.map((item) => {
              const active = isRouteActive(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  onClick={() => setPublicMenuOpen(false)}
                  className={cn(
                    "rounded-md px-3 py-2 text-sm font-medium transition-colors",
                    active
                      ? "bg-brand-primary text-brand-accent"
                      : "text-white hover:bg-brand-primary",
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
            <div className="mt-2 flex gap-2 border-t border-white/10 pt-3">
              <Button asChild variant="outline" size="sm" className="flex-1 rounded-full">
                <Link href={APP_ROUTES.login} onClick={() => setPublicMenuOpen(false)}>
                  Sign In
                </Link>
              </Button>
              <Button asChild variant="accent" size="sm" className="flex-1 rounded-full">
                <Link href={APP_ROUTES.register} onClick={() => setPublicMenuOpen(false)}>
                  Get Started
                </Link>
              </Button>
            </div>
          </nav>
        </div>
      ) : null}
    </header>
  );
}

export { Header as SiteHeader };
