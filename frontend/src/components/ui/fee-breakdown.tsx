"use client";

import { Info, TrendingUp } from "lucide-react";
import { calculateTotalCost, formatSuiAmount } from "@/lib/fees";

interface FeeBreakdownProps {
  amount: number;
  showDetails?: boolean;
  className?: string;
}

export function FeeBreakdown({ amount, showDetails = true, className = "" }: FeeBreakdownProps) {
  const { price, fee, total, feePercentage } = calculateTotalCost(amount);

  if (!showDetails) {
    return (
      <div className={`brutalist-mono text-sm ${className}`}>
        TOTAL: <span className="font-bold">{formatSuiAmount(total)}</span> TOKENS
        {" "}
        <span className="text-xs opacity-60">(INCL. {feePercentage} FEE)</span>
      </div>
    );
  }

  return (
    <div className={`space-y-0 ${className}`}>
      {/* Fee Info Banner */}
      <div className="flex items-start gap-3 p-4 border-4 border-foreground bg-background mb-0">
        <Info className="h-4 w-4 mt-0.5 flex-shrink-0" strokeWidth={3} />
        <div className="brutalist-mono text-xs uppercase">
          A SMALL <span className="font-bold">{feePercentage}</span> TRADING FEE HELPS MAINTAIN THE PLATFORM
        </div>
      </div>

      {/* Cost Breakdown */}
      <div className="space-y-0 border-4 border-t-0 border-foreground p-4">
        <div className="flex items-center justify-between brutalist-mono text-sm py-2 border-b-2 border-foreground">
          <span className="uppercase">BASE COST</span>
          <span className="font-bold">{formatSuiAmount(price)}</span>
        </div>

        <div className="flex items-center justify-between brutalist-mono text-sm py-2 border-b-2 border-foreground">
          <span className="uppercase flex items-center gap-1">
            TRADING FEE
            <span className="text-xs opacity-60">({feePercentage})</span>
          </span>
          <span className="font-bold">+{formatSuiAmount(fee)}</span>
        </div>

        <div className="flex items-center justify-between brutalist-mono py-3">
          <span className="font-bold uppercase flex items-center gap-2">
            <TrendingUp className="h-4 w-4" strokeWidth={3} />
            TOTAL COST
          </span>
          <span className="text-lg font-bold">
            {formatSuiAmount(total)}
          </span>
        </div>
      </div>
    </div>
  );
}

interface InlineFeeDisplayProps {
  amount: number;
}

export function InlineFeeDisplay({ amount }: InlineFeeDisplayProps) {
  const { fee, feePercentage } = calculateTotalCost(amount);

  return (
    <span className="inline-flex items-center gap-1 brutalist-mono text-xs uppercase">
      + {formatSuiAmount(fee)} FEE
      <span className="opacity-60">({feePercentage})</span>
    </span>
  );
}
