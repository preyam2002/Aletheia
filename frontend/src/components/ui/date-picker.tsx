"use client"

import * as React from "react"
import ReactDatePicker from "react-datepicker"
import "react-datepicker/dist/react-datepicker.css"
import { format } from "date-fns"
import { Calendar as CalendarIcon } from "lucide-react"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"

interface DatePickerProps {
  value?: string
  onChange: (value: string) => void
  placeholder?: string
  id?: string
  required?: boolean
  disabled?: boolean
  showTimeSelect?: boolean
  dateFormat?: string
}

export function DatePicker({
  value,
  onChange,
  placeholder = "Pick a date",
  id,
  required,
  disabled,
  showTimeSelect = false,
  dateFormat,
}: DatePickerProps) {
  const [open, setOpen] = React.useState(false)
  
  // Parse the value to a Date
  const date = React.useMemo(() => {
    if (!value) return undefined
    const parsed = new Date(value)
    return isNaN(parsed.getTime()) ? undefined : parsed
  }, [value])

  const [selectedDate, setSelectedDate] = React.useState<Date | undefined>(() => {
    if (date) return date
    if (showTimeSelect) return new Date()
    return undefined
  })

  // Update selectedDate when value changes
  React.useEffect(() => {
    if (date) {
      setSelectedDate(date)
    } else if (showTimeSelect && !selectedDate) {
      setSelectedDate(new Date())
    }
  }, [date, showTimeSelect])

  const handleDateSelect = (newDate: Date | null) => {
    if (newDate) {
      setSelectedDate(newDate)
      if (showTimeSelect) {
        // For date with time, update immediately
        const isoString = newDate.toISOString()
        onChange(isoString)
      } else {
        // For date-only, format and close immediately
        const formattedDate = format(newDate, "yyyy-MM-dd")
        onChange(formattedDate)
        setOpen(false)
      }
    }
  }

  const displayFormat = showTimeSelect 
    ? (dateFormat || "PPP p") // Date and time
    : "PPP" // Date only

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          variant={"outline"}
          disabled={disabled}
          className={cn(
            "w-full justify-start text-left font-normal",
            !selectedDate && "text-muted-foreground"
          )}
        >
          <CalendarIcon className="mr-2 h-4 w-4" />
          {selectedDate ? format(selectedDate, displayFormat) : <span>{placeholder}</span>}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <ReactDatePicker
          selected={selectedDate}
          onChange={handleDateSelect}
          disabled={disabled}
          inline
          showTimeSelect={showTimeSelect}
          timeIntervals={1}
          timeCaption="Time"
          dateFormat={showTimeSelect ? "MMMM d, yyyy h:mm aa" : "MMMM d, yyyy"}
          calendarClassName="custom-calendar"
        />
      </PopoverContent>
    </Popover>
  )
}

