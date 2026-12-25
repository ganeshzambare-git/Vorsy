"use client";

import * as React from "react";

import { Button } from "@/components/ui/button";

export interface ResendOtpControlProps {
  initialSeconds?: number;
  isResending?: boolean;
  onResend: () => Promise<boolean | void> | boolean | void;
}

export function ResendOtpControl({
  initialSeconds = 60,
  isResending = false,
  onResend,
}: ResendOtpControlProps) {
  const [remaining, setRemaining] = React.useState(initialSeconds);

  React.useEffect(() => {
    if (remaining <= 0) return undefined;
    const timer = window.setInterval(() => {
      setRemaining((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [remaining]);

  const handleClick = async () => {
    const result = await onResend();
    if (result !== false) {
      setRemaining(initialSeconds);
    }
  };

  return (
    <div className="flex items-center justify-between gap-3 text-xs">
      <span className="text-muted-foreground" aria-live="polite">
        {remaining > 0
          ? `Resend available in ${remaining}s`
          : "Didn't receive your verification code?"}
      </span>
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={remaining > 0 || isResending}
        isLoading={isResending}
        onClick={handleClick}
      >
        Resend OTP
      </Button>
    </div>
  );
}
