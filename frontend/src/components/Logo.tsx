"use client";

import { motion } from "framer-motion";
import { Eye } from "lucide-react";

interface LogoProps {
  size?: "sm" | "md" | "lg";
  animated?: boolean;
  showText?: boolean;
}

export function Logo({ size = "md", animated = true, showText = true }: LogoProps) {
  const sizeClasses = {
    sm: "h-6 w-6",
    md: "h-10 w-10",
    lg: "h-16 w-16",
  };

  const textSizes = {
    sm: "text-xl",
    md: "text-3xl",
    lg: "text-6xl",
  };

  return (
    <div className="flex items-center gap-4">
      {/* Eye Icon - Brutalist */}
      <div className="relative border-4 border-foreground p-2 bg-foreground">
        <Eye className={`${sizeClasses[size]} text-background`} strokeWidth={3} />
      </div>

      {/* Text - Brutalist */}
      {showText && (
        <span className={`${textSizes[size]} brutalist-title`}>
          ALETHEIA
        </span>
      )}
    </div>
  );
}
