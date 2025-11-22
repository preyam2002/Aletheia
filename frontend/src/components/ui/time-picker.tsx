"use client"

import * as React from "react"
import { Clock } from "lucide-react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

interface TimePickerProps {
  value: Date
  onChange: (date: Date) => void
  className?: string
}

export function TimePicker({ value, onChange, className }: TimePickerProps) {
  // Derived state from value
  const hours24 = value.getHours()
  const minutes = value.getMinutes()
  const isPm = hours24 >= 12
  const hours12 = hours24 % 12 || 12

  // Handle hour change (1-12)
  const handleHourChange = (newHour12: string) => {
    const parsed = parseInt(newHour12, 10)
    if (isNaN(parsed)) return

    // Clamp between 1 and 12
    let clamped = Math.max(1, Math.min(12, parsed))
    
    // Convert back to 24h
    let newHour24 = clamped
    if (isPm && clamped !== 12) newHour24 += 12
    if (!isPm && clamped === 12) newHour24 = 0

    const newDate = new Date(value)
    newDate.setHours(newHour24)
    onChange(newDate)
  }

  // Handle minute change (0-59)
  const handleMinuteChange = (newMinute: string) => {
    const parsed = parseInt(newMinute, 10)
    if (isNaN(parsed)) return

    // Clamp between 0 and 59
    const clamped = Math.max(0, Math.min(59, parsed))

    const newDate = new Date(value)
    newDate.setMinutes(clamped)
    onChange(newDate)
  }

  // Handle AM/PM toggle
  const toggleAmPm = () => {
    const newDate = new Date(value)
    const currentHours = newDate.getHours()
    
    if (currentHours >= 12) {
      // Switch to AM
      newDate.setHours(currentHours - 12)
    } else {
      // Switch to PM
      newDate.setHours(currentHours + 12)
    }
    onChange(newDate)
  }

  // Increment/Decrement helpers
  const adjustHour = (amount: number) => {
    const newDate = new Date(value)
    newDate.setHours(newDate.getHours() + amount)
    onChange(newDate)
  }

  const adjustMinute = (amount: number) => {
    const newDate = new Date(value)
    newDate.setMinutes(newDate.getMinutes() + amount)
    onChange(newDate)
  }

  const setNow = () => {
    onChange(new Date())
  }

  return (
    <div className={cn("flex flex-col gap-4 p-4 border-2 border-foreground rounded-lg bg-background", className)}>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm font-bold uppercase">
          <Clock className="h-4 w-4" />
          <span>Select Time</span>
        </div>
        <Button 
          variant="ghost" 
          size="sm" 
          onClick={setNow}
          className="h-6 text-xs hover:bg-muted"
        >
          Now
        </Button>
      </div>

      <div className="flex items-center justify-center gap-2">
        {/* Hours */}
        <div className="flex flex-col items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-6 w-full p-0 hover:bg-muted"
            onClick={() => adjustHour(1)}
          >
            ▲
          </Button>
          <Input
            type="number"
            min={1}
            max={12}
            value={hours12}
            onChange={(e) => handleHourChange(e.target.value)}
            className="w-16 text-center text-lg font-bold p-1 h-10 border-2 border-foreground focus-visible:ring-0"
          />
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-6 w-full p-0 hover:bg-muted"
            onClick={() => adjustHour(-1)}
          >
            ▼
          </Button>
        </div>

        <div className="text-2xl font-bold pb-2">:</div>

        {/* Minutes */}
        <div className="flex flex-col items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-6 w-full p-0 hover:bg-muted"
            onClick={() => adjustMinute(1)}
          >
            ▲
          </Button>
          <Input
            type="number"
            min={0}
            max={59}
            value={minutes.toString().padStart(2, '0')}
            onChange={(e) => handleMinuteChange(e.target.value)}
            className="w-16 text-center text-lg font-bold p-1 h-10 border-2 border-foreground focus-visible:ring-0"
          />
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-6 w-full p-0 hover:bg-muted"
            onClick={() => adjustMinute(-1)}
          >
            ▼
          </Button>
        </div>

        {/* AM/PM */}
        <div className="flex flex-col gap-1 ml-2">
          <Button
            type="button"
            variant={!isPm ? "default" : "outline"}
            size="sm"
            className={cn(
              "h-8 w-12 p-0 border-foreground text-xs font-bold transition-all",
              !isPm ? "bg-foreground text-background" : "hover:bg-muted"
            )}
            onClick={() => isPm && toggleAmPm()}
          >
            AM
          </Button>
          <Button
            type="button"
            variant={isPm ? "default" : "outline"}
            size="sm"
            className={cn(
              "h-8 w-12 p-0 border-foreground text-xs font-bold transition-all",
              isPm ? "bg-foreground text-background" : "hover:bg-muted"
            )}
            onClick={() => !isPm && toggleAmPm()}
          >
            PM
          </Button>
        </div>
      </div>
    </div>
  )
}

