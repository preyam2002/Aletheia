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
      <Label className="brutalist-mono text-xs font-bold uppercase">
        {label}
        {required && <span className="ml-1">*</span>}
      </Label>

      {children}

      {error && (
        <div className="flex items-start gap-2 border-4 border-foreground p-3 bg-foreground text-background">
          <AlertCircle className="h-4 w-4 mt-0.5 flex-shrink-0" strokeWidth={3} />
          <span className="brutalist-mono text-xs uppercase">{error}</span>
        </div>
      )}

      {success && !error && (
        <div className="flex items-center gap-2 border-4 border-foreground p-3">
          <CheckCircle2 className="h-4 w-4" strokeWidth={3} />
          <span className="brutalist-mono text-xs uppercase">LOOKS GOOD!</span>
        </div>
      )}

      {hint && !error && !success && (
        <div className="flex items-start gap-2 border-2 border-foreground p-3 opacity-60">
          <Info className="h-4 w-4 mt-0.5 flex-shrink-0" strokeWidth={3} />
          <span className="brutalist-mono text-xs uppercase">{hint}</span>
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
    <div className="space-y-6 border-4 border-foreground p-6 mb-4">
      <div className="space-y-2 border-b-4 border-foreground pb-4">
        <h3 className="brutalist-title text-xl">{title}</h3>
        {description && (
          <p className="brutalist-mono text-xs uppercase opacity-60">{description}</p>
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
    <div className={cn('flex items-center gap-4 pt-6 border-t-8 border-foreground', className)}>
      {children}
    </div>
  );
}
