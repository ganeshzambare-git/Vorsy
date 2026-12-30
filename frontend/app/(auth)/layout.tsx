import Link from "next/link";
import { Lock } from "lucide-react";
import type * as React from "react";

import { GlassPanel3D, SceneTransition } from "@/components/3d";
import { VorksyLogo } from "@/components/shared/vorksy-logo";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex min-h-screen flex-col justify-between text-spatial-text">
      <header className="glass-panel-3d border-b border-spatial-teal-light/20 bg-spatial-navy/85 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link href="/" className="inline-flex items-center py-1">
            <VorksyLogo variant="light" />
          </Link>
          <Link
            href="/projects"
            className="text-xs font-extrabold uppercase tracking-wider text-spatial-cyan hover:text-spatial-teal-light"
          >
            Browse Projects
          </Link>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-10 sm:py-12">
        <SceneTransition className="w-full max-w-md">
          <GlassPanel3D glow className="p-6 sm:p-8">
            {children}
            <div className="mt-6 flex items-center justify-center gap-2 border-t border-spatial-cyan/20 pt-4 text-xs text-spatial-muted">
              <Lock className="h-3.5 w-3.5 shrink-0 text-spatial-cyan" aria-hidden="true" />
              <span>Protected by role-based access &amp; OTP verification</span>
            </div>
          </GlassPanel3D>
        </SceneTransition>
      </main>

      <footer className="py-4 text-center text-xs font-medium text-spatial-muted">
        © 2026 VORKSY · Connecting Skills. Creating Opportunities.
      </footer>
    </div>
  );
}
