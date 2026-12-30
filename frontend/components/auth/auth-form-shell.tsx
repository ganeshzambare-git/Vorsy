import type * as React from "react";

export interface AuthFormShellProps {
  title: string;
  subtitle: string;
  serverError?: string | null;
  serverSuccess?: string | null;
  children: React.ReactNode;
}

export function AuthFormShell({
  title,
  subtitle,
  serverError,
  serverSuccess,
  children,
}: AuthFormShellProps) {
  return (
    <div className="space-y-6">
      <div className="text-center">
        <h1 className="font-heading text-2xl font-bold text-brand-primary">{title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>
      </div>

      {serverError ? (
        <div
          role="alert"
          className="rounded-xl border border-red-400/40 bg-red-500/15 px-3.5 py-2.5 text-xs font-medium text-red-200"
        >
          {serverError}
        </div>
      ) : null}

      {serverSuccess ? (
        <div
          role="status"
          className="rounded-xl border border-spatial-teal/50 bg-spatial-teal/15 px-3.5 py-2.5 text-xs font-medium text-spatial-teal-light"
        >
          {serverSuccess}
        </div>
      ) : null}

      {children}
    </div>
  );
}
