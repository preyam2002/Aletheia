"use client";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { RefreshCw } from "lucide-react";

interface RefreshButtonProps {
  onRefresh: () => void | Promise<void>;
  loading?: boolean;
  disabled?: boolean;
  label?: string;
  loadingLabel?: string;
  variant?: "default" | "outline" | "ghost" | "link" | "destructive" | "secondary";
  size?: "default" | "sm" | "lg" | "icon";
  className?: string;
}

export function RefreshButton({
  onRefresh,
  loading = false,
  disabled = false,
  label = "REFRESH",
  loadingLabel = "REFRESHING...",
  variant = "outline",
  size = "sm",
  className = "",
}: RefreshButtonProps) {
  return (
    <Button
      onClick={onRefresh}
      variant={variant}
      size={size}
      disabled={disabled || loading}
      className={className}
    >
      {loading ? (
        <span className="flex items-center gap-2 justify-center">
          <Spinner size="sm" />
          {loadingLabel}
        </span>
      ) : (
        <span className="flex items-center gap-2">
          <RefreshCw className="h-4 w-4" />
          {label}
        </span>
      )}
    </Button>
  );
}






