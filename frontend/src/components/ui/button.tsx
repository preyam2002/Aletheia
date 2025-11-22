import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap text-sm font-bold tracking-tight transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/90 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0 border-2 border-foreground/90 rounded-lg active:scale-95 hover:shadow-md",
  {
    variants: {
      variant: {
        default:
          "border-foreground bg-foreground text-background hover:bg-background hover:text-foreground hover:border-foreground hover:shadow-lg",
        destructive:
          "border-destructive bg-destructive text-destructive-foreground hover:bg-destructive/90 hover:shadow-destructive/20 hover:shadow-lg",
        outline:
          "border-foreground bg-background text-foreground hover:bg-foreground hover:text-background hover:shadow-lg",
        secondary:
          "border-foreground bg-muted text-foreground hover:bg-foreground hover:text-background hover:shadow-lg",
        ghost: "border-transparent hover:border-foreground hover:bg-foreground hover:text-background hover:shadow-md",
        link: "border-transparent text-foreground underline-offset-4 hover:underline font-bold active:scale-100",
        success:
          "border-success bg-success text-success-foreground hover:bg-success/90 hover:shadow-success/20 hover:shadow-lg",
        warning:
          "border-warning bg-warning text-warning-foreground hover:bg-warning/90 hover:shadow-warning/20 hover:shadow-lg",
      },
      size: {
        default: "h-11 px-6 py-3",
        sm: "h-9 px-4 py-2 text-xs",
        lg: "h-14 px-8 py-4 text-base",
        icon: "h-11 w-11",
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
