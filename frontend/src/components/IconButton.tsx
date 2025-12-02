"use client";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { LucideIcon } from "lucide-react";
import { ReactNode } from "react";

interface IconButtonProps {
  icon: LucideIcon;
  label: string;
  onClick: () => void | Promise<void>;
  disabled?: boolean;
  loading?: boolean;
  variant?: "default" | "secondary" | "destructive" | "outline" | "ghost" | "link";
  size?: "default" | "sm" | "lg" | "icon";
  iconPosition?: "left" | "right";
  className?: string;
  type?: "button" | "submit" | "reset";
}

export function IconButton({
  icon: Icon,
  label,
  onClick,
  disabled = false,
  loading = false,
  variant = "default",
  size = "default",
  iconPosition = "left",
  className = "",
  type = "button",
}: IconButtonProps) {
  const iconElement = loading ? (
    <Spinner className="h-4 w-4" />
  ) : (
    <Icon className="h-4 w-4" />
  );

  return (
    <Button
      type={type}
      variant={variant}
      size={size}
      onClick={onClick}
      disabled={disabled || loading}
      className={className}
    >
      {iconPosition === "left" && iconElement}
      {label}
      {iconPosition === "right" && iconElement}
    </Button>
  );
}






