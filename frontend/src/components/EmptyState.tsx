"use client";

import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { LucideIcon } from "lucide-react";
import { ReactNode } from "react";

interface EmptyStateProps {
  icon?: LucideIcon;
  title?: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
  className?: string;
  children?: ReactNode;
}

export function EmptyState({
  icon: Icon,
  title,
  message,
  actionLabel,
  onAction,
  className = "",
  children,
}: EmptyStateProps) {
  return (
    <Card className={`glassmorphic ${className}`}>
      <CardContent className="text-center py-12">
        {Icon && (
          <Icon className="h-12 w-12 text-muted-foreground mx-auto mb-4 opacity-50" />
        )}
        {title && (
          <p className="text-muted-foreground mb-2 font-semibold">{title}</p>
        )}
        {message && (
          <p className="text-xs text-muted-foreground/90 mb-4">{message}</p>
        )}
        {children}
        {onAction && actionLabel && (
          <Button onClick={onAction} variant="link" size="sm" className="mt-2">
            {actionLabel}
          </Button>
        )}
      </CardContent>
    </Card>
  );
}

interface EmptyListStateProps {
  icon?: LucideIcon;
  title?: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
  className?: string;
}

export function EmptyListState({
  icon: Icon,
  title = "No items found",
  message,
  actionLabel,
  onAction,
  className = "",
}: EmptyListStateProps) {
  return (
    <div className={`text-center py-8 ${className}`}>
      {Icon && (
        <Icon className="h-12 w-12 text-muted-foreground mx-auto mb-3 opacity-50" />
      )}
      <p className="text-muted-foreground mb-2">{title}</p>
      {message && (
        <p className="text-sm text-muted-foreground/90 mb-4">{message}</p>
      )}
      {onAction && actionLabel && (
        <Button onClick={onAction} variant="link" size="sm">
          {actionLabel}
        </Button>
      )}
    </div>
  );
}






