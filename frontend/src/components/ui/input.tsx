import * as React from "react"

import { cn } from "@/lib/utils"

const Input = React.forwardRef<HTMLInputElement, React.ComponentProps<"input">>(
  ({ className, type, ...props }, ref) => {
    return (
      <input
        type={type}
        className={cn(
          "flex h-11 w-full border-2 border-foreground/90 bg-background px-4 py-2 text-sm font-semibold transition-all duration-200 focus-visible:outline-none focus-visible:bg-foreground/90 focus-visible:text-background focus-visible:border-foreground focus-visible:shadow-lg hover:border-foreground hover:shadow-md disabled:cursor-not-allowed disabled:opacity-50 placeholder:text-muted-foreground file:border-0 file:bg-transparent file:text-sm file:font-bold rounded-lg invalid:border-destructive invalid:focus-visible:border-destructive",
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
