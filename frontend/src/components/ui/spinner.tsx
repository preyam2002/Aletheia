"use client"

import * as React from "react"
import { cn } from "@/lib/utils"

interface SpinnerProps extends React.HTMLAttributes<HTMLDivElement> {
  size?: "sm" | "md" | "lg"
}

export function Spinner({ className, size = "md", ...props }: SpinnerProps) {
  const sizeClasses = {
    sm: "h-4 w-4 border-[3px]",
    md: "h-6 w-6 border-4",
    lg: "h-8 w-8 border-4",
  }

  return (
    <div
      className={cn(
        "animate-spin border-foreground border-t-transparent",
        sizeClasses[size],
        className
      )}
      {...props}
    />
  )
}
