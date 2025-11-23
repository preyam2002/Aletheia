"use client";

import { Badge } from "@/components/ui/badge";
import { CheckCircle, Clock } from "lucide-react";

interface MarketStatusBadgeProps {
  isResolved: boolean;
  isOpen: boolean;
  className?: string;
}

export function MarketStatusBadge({
  isResolved,
  isOpen,
  className,
}: MarketStatusBadgeProps) {
  if (isResolved) {
    return (
      <Badge variant="default" className={`flex items-center gap-1 ${className || ""}`}>
        <CheckCircle className="h-3 w-3" />
        Resolved
      </Badge>
    );
  }

  if (isOpen) {
    return <Badge className={`bg-info text-info-foreground hover:bg-info/90 ${className}`}>Open</Badge>;
  }

  return <Badge variant="destructive" className={className}>Closed</Badge>;
}

