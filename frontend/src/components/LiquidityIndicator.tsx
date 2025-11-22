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
      ? "text-green-500"
      : liquidityLevel === "Medium"
      ? "text-yellow-500"
      : liquidityLevel === "Low"
      ? "text-orange-500"
      : "text-red-500";

  return (
    <Badge variant="outline" className={`text-xs ${liquidityColor} ${className}`}>
      {liquidityLevel} Liquidity ({totalShares} shares)
    </Badge>
  );
}

