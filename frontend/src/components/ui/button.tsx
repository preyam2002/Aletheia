import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "cyber-mono inline-flex items-center justify-center gap-2 whitespace-nowrap text-sm font-medium transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default:
          "neon-border bg-black text-cyan-400 hover:bg-cyan-400 hover:text-black",
        destructive:
          "border border-red-500/40 bg-black text-red-500 shadow-[0_0_4px_rgba(255,0,0,0.15),inset_0_0_2px_rgba(255,0,0,0.08)] hover:bg-red-950/20 hover:border-red-500",
        outline:
          "neon-border bg-black text-cyan-400 hover:bg-cyan-950/20",
        secondary:
          "neon-border-pink bg-black text-pink-400 hover:bg-pink-400 hover:text-black",
        ghost: "text-cyan-400 hover:bg-cyan-950/20",
        link: "text-cyan-400 underline-offset-4 hover:underline neon-text",
        success:
          "neon-border-green bg-black text-green-400 hover:bg-green-400 hover:text-black",
        warning:
          "border border-yellow-400/40 bg-black text-yellow-400 shadow-[0_0_4px_rgba(255,255,0,0.15),inset_0_0_2px_rgba(255,255,0,0.08)] hover:bg-yellow-950/20 hover:border-yellow-400",
      },
      size: {
        default: "h-9 px-4 py-2",
        sm: "h-8 px-3 text-xs",
        lg: "h-11 px-8",
        icon: "h-9 w-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button"
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    )
  }
)
Button.displayName = "Button"

export { Button, buttonVariants }
