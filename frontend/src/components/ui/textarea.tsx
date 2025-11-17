import * as React from "react"

import { cn } from "@/lib/utils"

const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.ComponentProps<"textarea">
>(({ className, ...props }, ref) => {
  return (
    <textarea
      className={cn(
        "flex min-h-[120px] w-full border-4 border-foreground bg-background px-4 py-3 brutalist-mono text-sm transition-all focus-visible:outline-none focus-visible:bg-foreground focus-visible:text-background disabled:cursor-not-allowed disabled:opacity-50 placeholder:text-muted-foreground placeholder:uppercase",
        className
      )}
      ref={ref}
      {...props}
    />
  )
})
Textarea.displayName = "Textarea"

export { Textarea }
