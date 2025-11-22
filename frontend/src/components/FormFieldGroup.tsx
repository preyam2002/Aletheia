"use client";

import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface FormFieldGroupProps {
  label: string;
  htmlFor?: string;
  required?: boolean;
  error?: string;
  description?: string;
  children: ReactNode;
  className?: string;
}

export function FormFieldGroup({
  label,
  htmlFor,
  required = false,
  error,
  description,
  children,
  className = "",
}: FormFieldGroupProps) {
  return (
    <div className={cn("space-y-2", className)}>
      <Label htmlFor={htmlFor} className="text-sm font-semibold">
        {label}
        {required && <span className="text-destructive ml-1">*</span>}
      </Label>
      {description && (
        <p className="text-xs text-muted-foreground">{description}</p>
      )}
      {children}
      {error && (
        <p className="text-xs text-destructive font-medium">{error}</p>
      )}
    </div>
  );
}

interface FormInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
  description?: string;
  required?: boolean;
}

export function FormInput({
  label,
  error,
  description,
  required,
  id,
  ...inputProps
}: FormInputProps) {
  const inputId = id || `input-${label.toLowerCase().replace(/\s+/g, "-")}`;

  return (
    <FormFieldGroup
      label={label}
      htmlFor={inputId}
      required={required}
      error={error}
      description={description}
    >
      <Input id={inputId} {...inputProps} />
    </FormFieldGroup>
  );
}

interface FormTextareaProps
  extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label: string;
  error?: string;
  description?: string;
  required?: boolean;
}

export function FormTextarea({
  label,
  error,
  description,
  required,
  id,
  ...textareaProps
}: FormTextareaProps) {
  const textareaId =
    id || `textarea-${label.toLowerCase().replace(/\s+/g, "-")}`;

  return (
    <FormFieldGroup
      label={label}
      htmlFor={textareaId}
      required={required}
      error={error}
      description={description}
    >
      <Textarea id={textareaId} {...textareaProps} />
    </FormFieldGroup>
  );
}

