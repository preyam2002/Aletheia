import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const badgeVariants = cva(
  "inline-flex items-center border-2 border-foreground/90 px-3 py-1 text-xs font-bold tracking-tight transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-ring/90 rounded-full hover:scale-105 active:scale-95",
  {
    variants: {
      variant: {
        default:
          "bg-foreground text-background hover:shadow-md",
        secondary:
          "bg-background text-foreground hover:bg-muted hover:shadow-md",
        destructive:
          "bg-destructive text-destructive-foreground border-destructive hover:shadow-destructive/20 hover:shadow-md",
        outline: "bg-background text-foreground hover:bg-foreground hover:text-background hover:shadow-md",
        success:
          "bg-success text-success-foreground border-success hover:shadow-success/20 hover:shadow-md",
        warning:
          "bg-warning text-warning-foreground border-warning hover:shadow-warning/20 hover:shadow-md",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <div className={cn(badgeVariants({ variant }), className)} {...props} />
  )
}

export { Badge, badgeVariants }
