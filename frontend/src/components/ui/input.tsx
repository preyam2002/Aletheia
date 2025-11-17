import * as React from "react"

import { cn } from "@/lib/utils"

const Input = React.forwardRef<HTMLInputElement, React.ComponentProps<"input">>(
  ({ className, type, ...props }, ref) => {
    return (
      <input
        type={type}
        className={cn(
          "cyber-mono flex h-9 w-full border border-cyan-400/30 bg-black px-3 py-1 text-base text-cyan-400 transition-all file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-cyan-400/40 focus-visible:outline-none focus-visible:border-cyan-400 focus-visible:shadow-[0_0_4px_rgba(0,217,255,0.2),inset_0_0_2px_rgba(0,217,255,0.1)] disabled:cursor-not-allowed disabled:opacity-50 md:text-sm",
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
