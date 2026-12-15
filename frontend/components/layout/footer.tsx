import Link from "next/link";

import { SITE_CONFIG } from "@/config/navigation";

export function Footer() {
  return (
    <footer className="border-t border-border bg-brand-primary text-white">
      <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-8 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <div>
          <p className="font-heading text-base font-bold text-white">{SITE_CONFIG.name}</p>
          <p className="mt-1 text-xs text-white/75">
            {SITE_CONFIG.tagline} · Milestone-Protected Workflows
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-5 text-xs text-white/80">
          <Link href="/projects" className="hover:text-brand-accent">
            Marketplace
          </Link>
          <Link href="/services" className="hover:text-brand-accent">
            Categories
          </Link>
          <Link href="/login" className="hover:text-brand-accent">
            Sign In
          </Link>
          <span className="font-mono text-white/60">© 2026 VORKSY</span>
        </div>
      </div>
    </footer>
  );
}
