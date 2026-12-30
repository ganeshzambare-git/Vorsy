"use client";

import Link from "next/link";
import { Lock } from "lucide-react";

import { Button } from "@/components/ui/button";
import { APP_ROUTES } from "@/lib/routes";
import { useAuthStore } from "@/stores/use-auth-store";

export function ServiceAuthGate({ nextPath }: { nextPath: string }) {
  const user = useAuthStore((s) => s.user);
  if (user) return null;

  const encodedNext = encodeURIComponent(nextPath);
  return (
    <div
      role="region"
      aria-label="Sign in required to submit project"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-spatial-cyan/25 bg-vorksy-yellow p-4 text-spatial-text shadow-elevated"
    >
      <div className="flex items-start gap-2.5">
        <Lock className="mt-0.5 h-4 w-4 shrink-0 text-spatial-text" aria-hidden="true" />
        <div>
          <p className="font-heading text-sm font-black uppercase">
            Sign In or Register Required to Submit a Project
          </p>
          <p className="text-xs font-medium text-spatial-text/80">
            Create an account or sign in as a Customer before submitting your project brief.
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button asChild variant="secondary" size="sm">
          <Link href={`${APP_ROUTES.login}?next=${encodedNext}`}>Sign In</Link>
        </Button>
        <Button asChild variant="default" size="sm">
          <Link href={`${APP_ROUTES.register}?next=${encodedNext}`}>Register</Link>
        </Button>
      </div>
    </div>
  );
}
