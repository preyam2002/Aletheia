"use client";

import { motion } from "framer-motion";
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
      <div className={`text-sm text-muted-foreground ${className}`}>
        Total: <span className="font-semibold text-foreground">{formatSuiAmount(total)}</span> tokens
        {" "}
        <span className="text-xs opacity-70">(incl. {feePercentage} fee)</span>
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: -10 }}
      animate={{ opacity: 1, y: 0 }}
      className={`space-y-3 ${className}`}
    >
      {/* Fee Info Banner */}
      <div className="flex items-start gap-2 p-3 rounded-lg bg-blue-500/10 border border-blue-500/20">
        <Info className="h-4 w-4 text-blue-400 mt-0.5 flex-shrink-0" />
        <div className="text-xs text-blue-300">
          A small <span className="font-semibold">{feePercentage}</span> trading fee helps maintain the platform and ensures sustainable operations.
        </div>
      </div>

      {/* Cost Breakdown */}
      <div className="space-y-2 p-4 rounded-xl bg-gradient-to-br from-primary/5 via-transparent to-accent/5 border border-border/50">
        <div className="flex items-center justify-between text-sm">
          <span className="text-muted-foreground">Base Cost</span>
          <span className="font-mono font-medium">{formatSuiAmount(price)}</span>
        </div>

        <div className="flex items-center justify-between text-sm">
          <span className="text-muted-foreground flex items-center gap-1">
            Trading Fee
            <span className="text-xs opacity-60">({feePercentage})</span>
          </span>
          <span className="font-mono font-medium text-blue-400">+{formatSuiAmount(fee)}</span>
        </div>

        <div className="h-px bg-gradient-to-r from-transparent via-border to-transparent my-2" />

        <div className="flex items-center justify-between">
          <span className="font-semibold text-foreground flex items-center gap-1">
            <TrendingUp className="h-4 w-4 text-primary" />
            Total Cost
          </span>
          <span className="text-lg font-bold font-mono bg-gradient-to-r from-primary to-accent bg-clip-text text-transparent">
            {formatSuiAmount(total)}
          </span>
        </div>
      </div>
    </motion.div>
  );
}

interface InlineFeeDisplayProps {
  amount: number;
}

export function InlineFeeDisplay({ amount }: InlineFeeDisplayProps) {
  const { fee, feePercentage } = calculateTotalCost(amount);

  return (
    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
      + {formatSuiAmount(fee)} fee
      <span className="opacity-60">({feePercentage})</span>
    </span>
  );
}
