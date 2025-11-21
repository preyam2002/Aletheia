'use client';

import { AlertCircle, CheckCircle2, Info } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Label } from '@/components/ui/label';
import { ReactNode } from 'react';

interface FormFieldProps {
  label: string;
  error?: string;
  success?: boolean;
  hint?: string;
  required?: boolean;
  children: ReactNode;
  className?: string;
}

export function FormField({
  label,
  error,
  success,
  hint,
  required,
  children,
  className,
}: FormFieldProps) {
  return (
    <div className={cn('space-y-3', className)}>
      <Label className="text-xs font-bold">
        {label}
        {required && <span className="ml-1">*</span>}
      </Label>

      {children}

      {error && (
        <div className="flex items-start gap-2 border-[3px] border-foreground/90 p-3 bg-foreground/90 text-background rounded-sm">
          <AlertCircle className="h-4 w-4 mt-0.5 flex-shrink-0" strokeWidth={2} />
          <span className="text-xs font-semibold">{error}</span>
        </div>
      )}

      {success && !error && (
        <div className="flex items-center gap-2 border-[3px] border-foreground/90 p-3 rounded-sm">
          <CheckCircle2 className="h-4 w-4" strokeWidth={2} />
          <span className="text-xs font-semibold">Looks good!</span>
        </div>
      )}

      {hint && !error && !success && (
        <div className="flex items-start gap-2 border-2 border-foreground/90 p-3 opacity-60 rounded-sm">
          <Info className="h-4 w-4 mt-0.5 flex-shrink-0" strokeWidth={2} />
          <span className="text-xs font-semibold">{hint}</span>
        </div>
      )}
    </div>
  );
}

interface FormSectionProps {
  title: string;
  description?: string;
  children: ReactNode;
}

export function FormSection({ title, description, children }: FormSectionProps) {
  return (
    <div className="space-y-6 border-[3px] border-foreground/90 p-6 mb-4 rounded-sm">
      <div className="space-y-2 border-b-[3px] border-foreground/90 pb-4">
        <h3 className="text-lg font-bold text-foreground/90">{title}</h3>
        {description && (
          <p className="text-xs font-semibold text-foreground/90 opacity-60">{description}</p>
        )}
      </div>
      {children}
    </div>
  );
}

interface FormActionsProps {
  children: ReactNode;
  className?: string;
}

export function FormActions({ children, className }: FormActionsProps) {
  return (
    <div className={cn('flex items-center gap-4 pt-6 border-t-[3px] border-foreground/90', className)}>
      {children}
    </div>
  );
}
