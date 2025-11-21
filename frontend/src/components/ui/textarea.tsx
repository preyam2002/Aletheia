import * as React from "react"

import { cn } from "@/lib/utils"

const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.ComponentProps<"textarea">
>(({ className, ...props }, ref) => {
  return (
    <textarea
      className={cn(
        "flex min-h-[120px] w-full border-2 border-foreground/90 bg-background px-4 py-3 text-sm font-semibold transition-all focus-visible:outline-none focus-visible:bg-foreground/90 focus-visible:text-background disabled:cursor-not-allowed disabled:opacity-50 placeholder:text-muted-foreground rounded-sm",
        className
      )}
      ref={ref}
      {...props}
    />
  )
})
Textarea.displayName = "Textarea"

export { Textarea }
