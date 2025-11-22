"use client";

import { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface CardGridProps {
  children: ReactNode;
  columns?: {
    default?: number;
    sm?: number;
    md?: number;
    lg?: number;
    xl?: number;
  };
  gap?: number;
  className?: string;
}

const gridColsMap: Record<number, string> = {
  1: "grid-cols-1",
  2: "grid-cols-2",
  3: "grid-cols-3",
  4: "grid-cols-4",
  5: "grid-cols-5",
  6: "grid-cols-6",
};

const gapMap: Record<number, string> = {
  1: "gap-1",
  2: "gap-2",
  3: "gap-3",
  4: "gap-4",
  5: "gap-5",
  6: "gap-6",
  8: "gap-8",
};

export function CardGrid({
  children,
  columns = { default: 1, sm: 2, lg: 3 },
  gap = 6,
  className = "",
}: CardGridProps) {
  return (
    <div
      className={cn(
        "grid",
        gapMap[gap] || `gap-${gap}`,
        gridColsMap[columns.default || 1] || `grid-cols-${columns.default || 1}`,
        columns.sm && (gridColsMap[columns.sm] || `sm:grid-cols-${columns.sm}`),
        columns.md && (gridColsMap[columns.md] || `md:grid-cols-${columns.md}`),
        columns.lg && (gridColsMap[columns.lg] || `lg:grid-cols-${columns.lg}`),
        columns.xl && (gridColsMap[columns.xl] || `xl:grid-cols-${columns.xl}`),
        "auto-rows-fr",
        className
      )}
    >
      {children}
    </div>
  );
}

