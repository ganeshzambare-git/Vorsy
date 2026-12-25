"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";

export interface TermsAcknowledgementProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  error?: string;
  id?: string;
}

export function TermsAcknowledgement({
  checked,
  onCheckedChange,
  error,
  id = "accepted-terms",
}: TermsAcknowledgementProps) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-start gap-2.5">
        <Checkbox
          id={id}
          checked={checked}
          onCheckedChange={(val) => onCheckedChange(val === true)}
          aria-invalid={Boolean(error) || undefined}
          className="mt-0.5"
        />
        <Label htmlFor={id} className="text-xs font-normal leading-relaxed text-muted-foreground">
          I agree to the{" "}
          <span className="font-medium text-brand-primary">VORKSY Terms of Service</span> and{" "}
          <span className="font-medium text-brand-primary">Privacy Policy</span>, including
          platform-managed escrow and controlled contact visibility rules.
        </Label>
      </div>
      {error ? (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
