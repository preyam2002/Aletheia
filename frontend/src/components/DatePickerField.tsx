"use client";

import { DatePicker } from "@/components/ui/date-picker";
import { FormFieldGroup } from "./FormFieldGroup";
import { Label } from "@/components/ui/label";

interface DatePickerFieldProps {
  label: string;
  value?: string;
  onChange: (value: string) => void;
  placeholder?: string;
  id?: string;
  required?: boolean;
  disabled?: boolean;
  showTimeSelect?: boolean;
  dateFormat?: string;
  error?: string;
  description?: string;
  className?: string;
}

export function DatePickerField({
  label,
  value,
  onChange,
  placeholder,
  id,
  required = false,
  disabled = false,
  showTimeSelect = false,
  dateFormat,
  error,
  description,
  className = "",
}: DatePickerFieldProps) {
  const fieldId = id || `datepicker-${label.toLowerCase().replace(/\s+/g, "-")}`;

  return (
    <FormFieldGroup
      label={label}
      htmlFor={fieldId}
      required={required}
      error={error}
      description={description}
      className={className}
    >
      <DatePicker
        id={fieldId}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        required={required}
        disabled={disabled}
        showTimeSelect={showTimeSelect}
        dateFormat={dateFormat}
      />
    </FormFieldGroup>
  );
}






