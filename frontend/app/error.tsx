"use client";

import { ErrorState } from "@/components/shared/error-state";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-brand-surface p-6">
      <div className="w-full max-w-md">
        <ErrorState
          title="Application Error"
          message={error.message || "An unexpected error occurred while rendering this page."}
          onRetry={reset}
        />
      </div>
    </div>
  );
}
