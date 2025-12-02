"use client";

import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { LucideIcon } from "lucide-react";

interface FilterOption {
  value: string;
  label: string;
  count?: number;
  icon?: LucideIcon;
  shortLabel?: string; // For mobile
}

interface FilterTabsProps {
  value: string;
  onValueChange: (value: string) => void;
  options: FilterOption[];
  className?: string;
}

export function FilterTabs({
  value,
  onValueChange,
  options,
  className = "",
}: FilterTabsProps) {
  return (
    <Tabs value={value} onValueChange={onValueChange} className={className}>
      <TabsList className="grid w-full grid-cols-3 gap-1">
        {options.map((option) => {
          const Icon = option.icon;
          const displayLabel = option.shortLabel || option.label;
          const countDisplay = option.count !== undefined ? ` (${option.count})` : "";

          return (
            <TabsTrigger
              key={option.value}
              value={option.value}
              className="text-xs sm:text-sm data-[state=active]:bg-chart-1 data-[state=active]:text-white"
            >
              {Icon && <Icon className="h-4 w-4 mr-2" />}
              <span className="hidden sm:inline">
                {option.label}
                {countDisplay}
              </span>
              <span className="sm:hidden">
                {displayLabel}
                {countDisplay}
              </span>
            </TabsTrigger>
          );
        })}
      </TabsList>
    </Tabs>
  );
}






