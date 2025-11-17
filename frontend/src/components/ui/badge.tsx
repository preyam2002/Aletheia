import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const badgeVariants = cva(
  "cyber-mono inline-flex items-center border px-2.5 py-0.5 text-xs font-medium transition-all",
  {
    variants: {
      variant: {
        default:
          "border-cyan-400/40 bg-cyan-950/20 text-cyan-400 shadow-[0_0_4px_rgba(0,217,255,0.15),inset_0_0_2px_rgba(0,217,255,0.08)]",
        secondary:
          "neon-border-pink bg-pink-950/20 text-pink-400",
        destructive:
          "border-red-500/40 bg-red-950/20 text-red-500 shadow-[0_0_4px_rgba(255,0,0,0.15),inset_0_0_2px_rgba(255,0,0,0.08)]",
        outline: "border-cyan-400/30 text-cyan-400",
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
