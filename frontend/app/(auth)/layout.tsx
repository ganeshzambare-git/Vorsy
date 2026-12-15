import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import type * as React from "react";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-brand-surface px-4 py-12">
      <Link
        href="/"
        className="mb-6 flex items-center gap-2 font-heading text-2xl font-bold text-brand-primary"
      >
        <span className="flex h-9 w-9 items-center justify-center rounded-md bg-brand-primary text-brand-accent">
          <ShieldCheck className="h-5 w-5" aria-hidden="true" />
        </span>
        <span>VORKSY</span>
      </Link>
      <div className="w-full max-w-md rounded-lg border border-border bg-white p-6 shadow-sm sm:p-8">
        {children}
      </div>
    </div>
  );
}
