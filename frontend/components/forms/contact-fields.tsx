"use client";

import { FormField } from "@/components/forms/form-field";
import { Input } from "@/components/ui/input";
import type { ContactInputValues } from "@/lib/validation/services";

export interface ContactFieldsProps {
  idPrefix: string;
  values: ContactInputValues;
  onChange: (next: ContactInputValues) => void;
  errors?: Partial<Record<keyof ContactInputValues, string>>;
  disabled?: boolean;
}

export function ContactFields({
  idPrefix,
  values,
  onChange,
  errors = {},
  disabled = false,
}: ContactFieldsProps) {
  return (
    <div className="grid gap-4 sm:grid-cols-3">
      <FormField
        label="WhatsApp Number"
        htmlFor={`${idPrefix}-whatsapp`}
        required
        hint="10-digit Indian mobile (6–9 prefix) or +91"
        error={errors.whatsapp}
      >
        <Input
          id={`${idPrefix}-whatsapp`}
          type="tel"
          inputMode="tel"
          value={values.whatsapp}
          hasError={Boolean(errors.whatsapp)}
          disabled={disabled}
          placeholder="9876543210"
          className="font-mono"
          onChange={(e) => onChange({ ...values, whatsapp: e.target.value })}
        />
      </FormField>

      <FormField
        label="Calling Phone Number"
        htmlFor={`${idPrefix}-phone`}
        required
        hint="10-digit Indian mobile (6–9 prefix) or +91"
        error={errors.phone}
      >
        <Input
          id={`${idPrefix}-phone`}
          type="tel"
          inputMode="tel"
          value={values.phone}
          hasError={Boolean(errors.phone)}
          disabled={disabled}
          placeholder="9876543210"
          className="font-mono"
          onChange={(e) => onChange({ ...values, phone: e.target.value })}
        />
      </FormField>

      <FormField
        label="Email Address"
        htmlFor={`${idPrefix}-email`}
        required
        hint="Used for moderated project updates"
        error={errors.email}
      >
        <Input
          id={`${idPrefix}-email`}
          type="email"
          value={values.email}
          hasError={Boolean(errors.email)}
          disabled={disabled}
          placeholder="contact@company.in"
          onChange={(e) => onChange({ ...values, email: e.target.value })}
        />
      </FormField>
    </div>
  );
}
