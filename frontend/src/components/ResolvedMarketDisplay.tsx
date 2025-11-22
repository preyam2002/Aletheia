"use client";

import { Card } from "@/components/ui/card";
import { CheckCircle } from "lucide-react";

interface ResolvedMarketDisplayProps {
  isMultiOutcome?: boolean;
  outcome?: boolean; // For binary: true = YES, false = NO
  winningOutcomeIndex?: number;
  outcomes?: string[];
  finalProbability?: number; // 0-100
  className?: string;
}

export function ResolvedMarketDisplay({
  isMultiOutcome = false,
  outcome,
  winningOutcomeIndex,
  outcomes,
  finalProbability,
  className = "",
}: ResolvedMarketDisplayProps) {
  return (
    <div className={`text-center py-4 px-6 bg-gray-800/50 border border-gray-700/50 rounded-lg ${className}`}>
      <p className="text-sm text-foreground mb-1">Resolved by AI Oracle</p>
      {isMultiOutcome ? (
        <>
          {winningOutcomeIndex !== undefined &&
          outcomes?.[winningOutcomeIndex] ? (
            <div className="flex items-center justify-center gap-2">
              <CheckCircle className="h-5 w-5 text-primary" />
              <p className="text-2xl font-bold">
                {outcomes[winningOutcomeIndex]}
              </p>
            </div>
          ) : (
            <p className="text-2xl font-bold">Resolved</p>
          )}
        </>
      ) : (
        <>
          <p className="text-2xl font-bold">{outcome ? "YES" : "NO"}</p>
          {finalProbability !== undefined && (
            <p className="text-xs text-muted-foreground mt-2">
              Final probability: {finalProbability.toFixed(1)}%
            </p>
          )}
        </>
      )}
    </div>
  );
}

