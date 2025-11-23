"use client";

import { Clock } from "lucide-react";

interface MarketTimeDisplayProps {
  closeTime: number;
  resolveTime?: number;
  isResolved: boolean;
  className?: string;
}

export function MarketTimeDisplay({
  closeTime,
  resolveTime,
  isResolved,
  className = "",
}: MarketTimeDisplayProps) {
  const formatTime = (ms: number): string => {
    if (ms <= 0) return "Closed";
    const days = Math.floor(ms / (24 * 60 * 60 * 1000));
    const hours = Math.floor((ms % (24 * 60 * 60 * 1000)) / (60 * 60 * 1000));
    const minutes = Math.floor((ms % (60 * 60 * 1000)) / (60 * 1000));

    if (days > 0) return `${days}d ${hours}h`;
    if (hours > 0) return `${hours}h ${minutes}m`;
    return `${minutes}m`;
  };

  const isOpen = Date.now() < closeTime;
  const timeRemaining = closeTime - Date.now();
  
  // Calculate resolution time remaining
  const resolutionTimeRemaining = resolveTime ? resolveTime - Date.now() : 0;
  const resolutionMinutes = Math.floor(resolutionTimeRemaining / (1000 * 60));

  return (
    <div className={`flex items-center gap-1.5 text-xs text-muted-foreground ${className}`}>
      <Clock className="h-3.5 w-3.5" />
      {isResolved
        ? "Resolved"
        : isOpen
        ? `${formatTime(timeRemaining)} left`
        : resolveTime && resolutionTimeRemaining > 0
        ? `Resolution in ${resolutionMinutes} mins`
        : "Resolution pending..."}
    </div>
  );
}

