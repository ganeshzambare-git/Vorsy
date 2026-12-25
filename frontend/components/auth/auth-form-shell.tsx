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
          className="rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-xs font-medium text-destructive"
        >
          {serverError}
        </div>
      ) : null}

      {serverSuccess ? (
        <div
          role="status"
          className="rounded-xl border border-brand-teal/40 bg-brand-unlocked px-3.5 py-2.5 text-xs font-medium text-brand-teal"
        >
          {serverSuccess}
        </div>
      ) : null}

      {children}
    </div>
  );
}
