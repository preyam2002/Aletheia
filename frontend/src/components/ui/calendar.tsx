"use client"

import * as React from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { DayPicker } from "react-day-picker"

import { cn } from "@/lib/utils"
import { buttonVariants } from "@/components/ui/button"

export type CalendarProps = React.ComponentProps<typeof DayPicker>

function Calendar({
  className,
  classNames,
  showOutsideDays = true,
  ...props
}: CalendarProps) {
  return (
    <DayPicker
      showOutsideDays={showOutsideDays}
      className={cn("p-4 bg-popover text-popover-foreground border-2 border-foreground rounded-lg", className)}
      classNames={{
        months: "flex flex-col sm:flex-row space-y-4 sm:space-x-4 sm:space-y-0",
        month: "space-y-4",
        caption: "flex justify-center pt-1 relative items-center",
        caption_label: "brutalist-mono text-xs font-bold uppercase",
        nav: "space-x-1 flex items-center",
        nav_button: cn(
          buttonVariants({ variant: "outline" }),
          "h-8 w-8 bg-transparent p-0 border-foreground"
        ),
        nav_button_previous: "absolute left-1",
        nav_button_next: "absolute right-1",
        table: "w-full border-collapse space-y-1",
        head_row: "flex mb-2 gap-0",
        head_cell:
          "brutalist-mono text-xs font-bold uppercase w-10 flex items-center justify-center",
        row: "flex w-full mt-2 gap-0",
        cell: "h-10 w-10 text-center text-sm p-0 relative border border-foreground",
        day: cn(
          "h-full w-full p-0 brutalist-mono text-xs font-bold hover:bg-foreground hover:text-background transition-all"
        ),
        day_range_end: "day-range-end",
        day_selected:
          "bg-foreground text-background",
        day_today: "border-4 border-foreground font-bold",
        day_outside:
          "day-outside opacity-30",
        day_disabled: "opacity-30 cursor-not-allowed",
        day_range_middle:
          "aria-selected:bg-foreground/50",
        day_hidden: "invisible",
        ...classNames,
      }}
      {...props}
    />
  )
}
Calendar.displayName = "Calendar"

export { Calendar }
