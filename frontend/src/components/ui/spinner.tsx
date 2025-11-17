"use client"

import * as React from "react"
import { cn } from "@/lib/utils"

interface SpinnerProps extends React.HTMLAttributes<HTMLDivElement> {
  size?: "sm" | "md" | "lg"
}

export function Spinner({ className, size = "md", ...props }: SpinnerProps) {
  const sizeClasses = {
    sm: "h-4 w-4 border",
    md: "h-6 w-6 border",
    lg: "h-8 w-8 border",
  }

  return (
    <div
      className={cn(
        "animate-spin rounded-full border-t-transparent border-cyan-400 shadow-[0_0_4px_rgba(0,217,255,0.2)]",
        sizeClasses[size],
        className
      )}
      {...props}
    />
  )
}

