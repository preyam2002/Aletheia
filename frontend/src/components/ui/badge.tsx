import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const badgeVariants = cva(
  "cyber-mono inline-flex items-center border-2 px-2.5 py-0.5 text-xs font-bold uppercase transition-all",
  {
    variants: {
      variant: {
        default:
          "border-cyan-400 bg-cyan-950/20 text-cyan-400 shadow-[0_0_5px_#00ffff,inset_0_0_5px_#00ffff]",
        secondary:
          "neon-border-pink bg-pink-950/20 text-pink-400",
        destructive:
          "border-red-500 bg-red-950/20 text-red-500 shadow-[0_0_5px_#ff0000,inset_0_0_5px_#ff0000]",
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
