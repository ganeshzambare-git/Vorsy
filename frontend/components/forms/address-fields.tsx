"use client";

import { FormField } from "@/components/forms/form-field";
import { Input } from "@/components/ui/input";
import type { AddressInputValues } from "@/lib/validation/services";

export interface AddressFieldsProps {
  idPrefix: string;
  values: AddressInputValues;
  onChange: (next: AddressInputValues) => void;
  errors?: Partial<Record<keyof AddressInputValues, string>>;
  disabled?: boolean;
  addressLabel?: string;
}

export function AddressFields({
  idPrefix,
  values,
  onChange,
  errors = {},
  disabled = false,
  addressLabel = "Complete Address",
}: AddressFieldsProps) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <FormField
        label={addressLabel}
        htmlFor={`${idPrefix}-address-line`}
        required={!disabled}
        error={errors.addressLine}
        className="sm:col-span-2"
      >
        <Input
          id={`${idPrefix}-address-line`}
          value={values.addressLine}
          hasError={Boolean(errors.addressLine)}
          disabled={disabled}
          placeholder="Plot/Flat, building, street, landmark"
          onChange={(e) => onChange({ ...values, addressLine: e.target.value })}
        />
      </FormField>

      <FormField
        label="City"
        htmlFor={`${idPrefix}-city`}
        required={!disabled}
        error={errors.city}
      >
        <Input
          id={`${idPrefix}-city`}
          value={values.city}
          hasError={Boolean(errors.city)}
          disabled={disabled}
          placeholder="Bengaluru"
          onChange={(e) => onChange({ ...values, city: e.target.value })}
        />
      </FormField>

      <FormField
        label="State"
        htmlFor={`${idPrefix}-state`}
        required={!disabled}
        error={errors.state}
      >
        <Input
          id={`${idPrefix}-state`}
          value={values.state}
          hasError={Boolean(errors.state)}
          disabled={disabled}
          placeholder="Karnataka"
          onChange={(e) => onChange({ ...values, state: e.target.value })}
        />
      </FormField>

      <FormField
        label="PIN Code"
        htmlFor={`${idPrefix}-pin`}
        required={!disabled}
        hint="6-digit Indian PIN code"
        error={errors.pinCode}
      >
        <Input
          id={`${idPrefix}-pin`}
          inputMode="numeric"
          maxLength={6}
          value={values.pinCode}
          hasError={Boolean(errors.pinCode)}
          disabled={disabled}
          placeholder="560001"
          className="font-mono"
          onChange={(e) => onChange({ ...values, pinCode: e.target.value })}
        />
      </FormField>
    </div>
  );
}
