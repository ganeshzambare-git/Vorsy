"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ArrowUpRight, ChevronDown, LogOut, Menu, X } from "lucide-react";

import { VorksyLogo } from "@/components/shared/vorksy-logo";
import { Button } from "@/components/ui/button";
import { ROLE_NAV_ITEMS } from "@/config/navigation";
import { logoutSession } from "@/lib/apiclient";
import { APP_ROUTES } from "@/lib/routes";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/stores/use-auth-store";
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
  const [servicesOpen, setServicesOpen] = React.useState(false);
  const mobileToggleRef = React.useRef<HTMLButtonElement | null>(null);
  const servicesMenuRef = React.useRef<HTMLDivElement | null>(null);
  const navItems = ROLE_NAV_ITEMS[role];
  const authUser = useAuthStore((s) => s.user);
  const dashboardHref =
    authUser?.account_type === "admin"
      ? APP_ROUTES.adminOverview
      : authUser?.account_type === "freelancer"
        ? APP_ROUTES.freelancerDashboard
        : APP_ROUTES.clientDashboard;
  const roleDisplayLabel =
    authUser?.account_type === "admin"
      ? "Admin"
      : authUser?.account_type === "freelancer"
        ? "Worker"
        : "Customer";

  const serviceDropdownLinks = [
    { label: "All Services", href: APP_ROUTES.servicesHub },
    { label: "Electrical", href: APP_ROUTES.serviceElectrical },
    { label: "Media Production", href: APP_ROUTES.serviceMediaProduction },
    { label: "AI & IT Solutions", href: APP_ROUTES.serviceItSolutions },
  ];

  React.useEffect(() => {
    if (!servicesOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (servicesMenuRef.current && !servicesMenuRef.current.contains(event.target as Node)) {
        setServicesOpen(false);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setServicesOpen(false);
    };
    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [servicesOpen]);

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
    <header className="glass-panel-3d sticky top-0 z-40 border-b border-spatial-teal-light/20 bg-spatial-navy/85 text-spatial-text backdrop-blur-xl">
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
          className="hidden min-w-0 flex-1 items-center justify-center gap-6 lg:flex xl:gap-8"
        >
          {navItems.map((item) => {
            const active = isRouteActive(pathname, item.href);
            if (role === "public" && item.href === APP_ROUTES.servicesHub) {
              const serviceActive = active || pathname.startsWith("/services");
              return (
                <div
                  key={item.href}
                  ref={servicesMenuRef}
                  className="relative"
                  onMouseEnter={() => setServicesOpen(true)}
                  onMouseLeave={() => setServicesOpen(false)}
                >
                  <button
                    type="button"
                    aria-expanded={servicesOpen}
                    aria-haspopup="menu"
                    onClick={() => setServicesOpen((prev) => !prev)}
                    className={cn(
                      "inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-bold uppercase tracking-wide transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-spatial-cyan",
                      serviceActive
                        ? "text-spatial-cyan underline decoration-spatial-cyan decoration-2 underline-offset-8"
                        : "text-spatial-secondary hover:text-spatial-teal-light",
                    )}
                  >
                    <span>{item.label}</span>
                    <ChevronDown
                      className={cn("h-3.5 w-3.5 transition-transform", servicesOpen && "rotate-180")}
                      aria-hidden="true"
                    />
                  </button>

                  {servicesOpen ? (
                    <div
                      role="menu"
                      aria-label="Services submenu"
                      className="glass-panel-3d absolute left-0 top-full z-50 mt-2 w-60 rounded-2xl border border-spatial-cyan/35 bg-spatial-surface/95 p-2 text-spatial-text shadow-elevated"
                    >
                      {serviceDropdownLinks.map((sub) => (
                        <Link
                          key={sub.href}
                          role="menuitem"
                          href={sub.href}
                          onClick={() => setServicesOpen(false)}
                          className={cn(
                            "block rounded-xl px-3 py-2 text-xs font-bold uppercase tracking-wide transition-colors",
                            isRouteActive(pathname, sub.href)
                              ? "bg-spatial-cyan/20 text-spatial-cyan"
                              : "text-spatial-secondary hover:bg-spatial-teal/15 hover:text-spatial-teal-light",
                          )}
                        >
                          {sub.label}
                        </Link>
                      ))}
                    </div>
                  ) : null}
                </div>
              );
            }
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "shrink-0 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-bold uppercase tracking-wide transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-spatial-cyan",
                  active
                    ? "text-spatial-cyan underline decoration-spatial-cyan decoration-2 underline-offset-8"
                    : "text-spatial-secondary hover:text-spatial-teal-light",
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex shrink-0 items-center gap-2">
          {role === "public" ? (
            <>
              {authUser ? (
                <>
                  <span className="hidden rounded-full border border-spatial-teal-light/45 bg-spatial-surface/80 px-2.5 py-1 font-mono text-[11px] font-bold uppercase text-spatial-teal-light sm:inline-flex">
                    {roleDisplayLabel}
                  </span>
                  <Button asChild variant="yellow" size="sm">
                    <Link href={dashboardHref}>Dashboard</Link>
                  </Button>
                  <SignOutButton />
                </>
              ) : (
                <>
                  <Button
                    asChild
                    variant="secondary"
                    size="sm"
                    className="hidden px-3.5 sm:inline-flex"
                  >
                    <Link href={APP_ROUTES.login}>Login</Link>
                  </Button>
                  <Button
                    asChild
                    variant="default"
                    size="sm"
                    className="px-3.5 font-bold sm:px-4"
                  >
                    <Link href={APP_ROUTES.register}>
                      <span>Register</span>
                      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </Button>
                </>
              )}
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
        <div className="border-t border-spatial-teal-light/15 bg-spatial-navy/95 px-4 py-4 backdrop-blur-xl lg:hidden">
          <nav aria-label="Mobile public navigation" className="flex flex-col gap-1.5">
            {navItems.map((item) => {
              const active = isRouteActive(pathname, item.href);
              if (item.href === APP_ROUTES.servicesHub) {
                return (
                  <div key={item.href} className="space-y-1">
                    <Link
                      href={item.href}
                      onClick={() => setPublicMenuOpen(false)}
                      className="block rounded-lg px-3 py-2 text-sm font-bold uppercase text-spatial-cyan"
                    >
                      {item.label}
                    </Link>
                    <div className="ml-3 flex flex-col gap-1 border-l-2 border-spatial-teal/50 pl-3">
                      {serviceDropdownLinks.slice(1).map((sub) => (
                        <Link
                          key={sub.href}
                          href={sub.href}
                          onClick={() => setPublicMenuOpen(false)}
                          className="rounded-md px-2 py-1.5 text-xs font-semibold uppercase text-spatial-secondary hover:text-spatial-teal-light"
                        >
                          {sub.label}
                        </Link>
                      ))}
                    </div>
                  </div>
                );
              }
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  onClick={() => setPublicMenuOpen(false)}
                  className={cn(
                    "rounded-lg px-3 py-2 text-sm font-semibold uppercase transition-colors",
                    active
                      ? "bg-spatial-cyan/20 text-spatial-cyan"
                      : "text-spatial-text hover:bg-spatial-surface/80",
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
            <div className="mt-2 flex gap-2 border-t border-spatial-teal-light/15 pt-3">
              <Button asChild variant="outline" size="sm" className="flex-1">
                <Link href={APP_ROUTES.login} onClick={() => setPublicMenuOpen(false)}>
                  Login
                </Link>
              </Button>
              <Button asChild variant="default" size="sm" className="flex-1">
                <Link href={APP_ROUTES.register} onClick={() => setPublicMenuOpen(false)}>
                  Register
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
