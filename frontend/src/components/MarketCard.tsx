"use client";

import { CardContent, CardHeader } from "@/components/ui/card";
import { Market } from "@/hooks/useMarkets";
import { PrivacyMode } from "@/lib/privacy";
import { MarketHeader } from "./MarketHeader";
import { MarketTimeDisplay } from "./MarketTimeDisplay";
import { BinaryProbabilityDisplay, MultiOutcomeProbabilityDisplay } from "./ProbabilityDisplay";
import { ResolvedMarketDisplay } from "./ResolvedMarketDisplay";
import { AnimatedCard } from "./AnimatedCard";

interface MarketCardProps {
  market: Market;
}

export function MarketCard({ market }: MarketCardProps) {
  const isOpen = Date.now() < market.closeTime;
  const marketType = market.marketType || "binary";
  const isMultiOutcome = marketType === "multi-outcome";

  // Calculate probabilities for binary markets
  const probabilityYes = market.probabilityYes / 100; // Convert to percentage
  const probabilityNo = (10000 - market.probabilityYes) / 100;

  // Calculate probabilities for multi-outcome markets
  let outcomeProbabilities: number[] = [];
  if (isMultiOutcome) {
    const outcomeCount = market.outcomeCount || market.outcomes?.length || 0;
    
    if (market.outcomeProbabilities && 
        Array.isArray(market.outcomeProbabilities) && 
        market.outcomeProbabilities.length === outcomeCount) {
      outcomeProbabilities = market.outcomeProbabilities;
      
      // Normalize probabilities if they don't sum to ~100% (10000 bps)
      // This handles legacy data or backend calculation errors
      const sum = outcomeProbabilities.reduce((a, b) => a + b, 0);
      if (sum > 0 && (sum < 9900 || sum > 10100)) {
        outcomeProbabilities = outcomeProbabilities.map(p => Math.round((p / sum) * 10000));
      }
    } else {
      // Fallback: equal probability distribution
      const equalProb = outcomeCount > 0 ? Math.round(10000 / outcomeCount) : 0;
      outcomeProbabilities = Array(outcomeCount).fill(equalProb);
    }
  }

  // Calculate total shares for binary markets
  const totalShares = market.qYes + market.qNo;

  return (
    <AnimatedCard href={`/market/${market.id}`}>
      <CardHeader className="relative z-10 pb-3">
            <MarketHeader
              statement={market.statement}
              category={market.category}
              privacyMode={market.privacyMode as PrivacyMode}
              sealEnabled={market.sealEnabled}
              nautilusEnabled={market.nautilusEnabled}
              anonymizeTraders={market.anonymizeTraders}
              creator={market.creator}
              isResolved={market.isResolved}
              isOpen={isOpen}
              marketType={marketType}
              outcomeCount={market.outcomeCount}
              outcomes={market.outcomes}
            />
            {!isMultiOutcome && (
              <div className="text-xs text-muted-foreground mt-2 text-right">
                {totalShares} total shares
              </div>
            )}
          </CardHeader>

          <CardContent className="relative z-10 space-y-3 flex-1 flex flex-col">
            {market.isResolved ? (
              <ResolvedMarketDisplay
                isMultiOutcome={isMultiOutcome}
                outcome={market.outcome}
                winningOutcomeIndex={market.winningOutcomeIndex}
                outcomes={market.outcomes}
                finalProbability={probabilityYes}
              />
            ) : (
              <>
                {isMultiOutcome ? (
                  <MultiOutcomeProbabilityDisplay
                    outcomes={market.outcomes || []}
                    probabilities={outcomeProbabilities}
                    isResolved={market.isResolved}
                    winningOutcomeIndex={market.winningOutcomeIndex}
                  />
                ) : (
                  <BinaryProbabilityDisplay
                    probabilityYes={probabilityYes}
                    probabilityNo={probabilityNo}
                    qYes={market.qYes}
                    qNo={market.qNo}
                    isResolved={market.isResolved}
                    outcome={market.outcome}
                  />
                )}
              </>
            )}

            {/* Footer Info */}
            <div className="flex items-center justify-between pt-2 border-t border-border/50 mt-auto">
              <MarketTimeDisplay
                closeTime={market.closeTime}
                isResolved={market.isResolved}
              />
            </div>
      </CardContent>
    </AnimatedCard>
  );
}
