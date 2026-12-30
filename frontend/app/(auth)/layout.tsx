import Link from "next/link";
import { Lock } from "lucide-react";
import type * as React from "react";

import { VorksyLogo } from "@/components/shared/vorksy-logo";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col justify-between bg-vorksy-canvas text-black">
      <header className="border-b-2 border-black bg-black text-white">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link href="/" className="inline-flex items-center py-1">
            <VorksyLogo variant="light" />
          </Link>
          <Link
            href="/projects"
            className="text-xs font-extrabold uppercase tracking-wider text-vorksy-lime hover:text-vorksy-yellow"
          >
            Browse Projects
          </Link>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-10 sm:py-12">
        <div className="w-full max-w-md rounded-2xl border-2 border-black bg-white p-6 shadow-brutal sm:p-8">
          {children}
          <div className="mt-6 flex items-center justify-center gap-2 border-t border-black/15 pt-4 text-xs text-muted-foreground">
            <Lock className="h-3.5 w-3.5 shrink-0 text-vorksy-orange" aria-hidden="true" />
            <span>Protected by role-based access &amp; OTP verification</span>
          </div>
        </div>
      </main>

      <footer className="py-4 text-center text-xs font-medium text-neutral-600">
        © 2026 VORKSY · Where Ideas Meet Talent
      </footer>
    </div>
  );
}
