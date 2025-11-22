"use client";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { ReactNode } from "react";

interface TransactionButtonProps {
  onClick?: () => void | Promise<void>;
  disabled?: boolean;
  loading?: boolean;
  children: ReactNode;
  variant?: "default" | "secondary" | "destructive" | "outline" | "ghost" | "link";
  size?: "default" | "sm" | "lg" | "icon";
  className?: string;
  type?: "button" | "submit" | "reset";
}

export function TransactionButton({
  onClick,
  disabled = false,
  loading = false,
  children,
  variant = "default",
  size = "default",
  className = "",
  type = "button",
}: TransactionButtonProps) {
  return (
    <Button
      type={type}
      variant={variant}
      size={size}
      onClick={onClick}
      disabled={disabled || loading}
      className={className}
    >
      {loading && <Spinner className="mr-2 h-4 w-4" />}
      {children}
    </Button>
  );
}

