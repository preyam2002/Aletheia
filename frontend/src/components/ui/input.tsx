import * as React from "react"

import { cn } from "@/lib/utils"

const Input = React.forwardRef<HTMLInputElement, React.ComponentProps<"input">>(
  ({ className, type, ...props }, ref) => {
    return (
      <input
        type={type}
        className={cn(
          "flex h-11 w-full border-4 border-foreground bg-background px-4 py-2 brutalist-mono text-sm transition-all focus-visible:outline-none focus-visible:bg-foreground focus-visible:text-background disabled:cursor-not-allowed disabled:opacity-50 placeholder:text-muted-foreground placeholder:uppercase file:border-0 file:bg-transparent file:brutalist-mono file:text-sm file:font-bold",
          className
        )}
        ref={ref}
        {...props}
      />
    )
  }
)
Input.displayName = "Input"

export { Input }
