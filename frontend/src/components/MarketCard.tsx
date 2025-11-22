"use client";

import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { motion } from "framer-motion";
import Link from "next/link";
import { Market } from "@/hooks/useMarkets";
import { PrivacyMode } from "@/lib/privacy";
import { MarketHeader } from "./MarketHeader";
import { MarketTimeDisplay } from "./MarketTimeDisplay";
import { BinaryProbabilityDisplay, MultiOutcomeProbabilityDisplay } from "./ProbabilityDisplay";
import { ResolvedMarketDisplay } from "./ResolvedMarketDisplay";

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
    if (market.outcomeProbabilities && Array.isArray(market.outcomeProbabilities)) {
      outcomeProbabilities = market.outcomeProbabilities;
    } else {
      // Fallback: equal probability distribution
      const outcomeCount = market.outcomeCount || market.outcomes?.length || 0;
      const equalProb = outcomeCount > 0 ? Math.round(10000 / outcomeCount) : 0;
      outcomeProbabilities = Array(outcomeCount).fill(equalProb);
    }
  }

  // Calculate total shares for binary markets
  const totalShares = market.qYes + market.qNo;

  return (
    <Link href={`/graph/${market.id}`} className="h-full">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        whileHover={{ scale: 1.02, y: -4 }}
        className="cursor-pointer h-full"
      >
        <Card className="glassmorphic hover:border-primary/30 transition-all duration-300 overflow-visible relative group h-full flex flex-col !bg-background/60">
          <div className="absolute inset-0 bg-gradient-to-br from-primary/5 via-transparent to-accent/5 opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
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
    </Card>
      </motion.div>
    </Link>
  );
}
