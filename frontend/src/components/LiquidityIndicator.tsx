"use client";

import { Badge } from "@/components/ui/badge";

interface LiquidityIndicatorProps {
  totalShares: number;
  className?: string;
}

export function LiquidityIndicator({
  totalShares,
  className = "",
}: LiquidityIndicatorProps) {
  const liquidityLevel =
    totalShares > 100
      ? "High"
      : totalShares > 50
      ? "Medium"
      : totalShares > 10
      ? "Low"
      : "Very Low";

  const liquidityColor =
    liquidityLevel === "High"
      ? "text-chart-2"
      : totalShares >= 1000
      ? "text-highlight"
      : totalShares >= 100
      ? "text-chart-4"
      : "text-destructive";

  return (
    <Badge variant="outline" className={`text-xs ${liquidityColor} ${className}`}>
      {liquidityLevel} Liquidity ({totalShares} shares)
    </Badge>
  );
}






