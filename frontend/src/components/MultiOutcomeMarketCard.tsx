"use client";

import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { motion } from "framer-motion";
import Link from "next/link";
import { MarketHeader } from "./MarketHeader";
import { MarketTimeDisplay } from "./MarketTimeDisplay";
import { MultiOutcomeProbabilityDisplay } from "./ProbabilityDisplay";
import { ResolvedMarketDisplay } from "./ResolvedMarketDisplay";
import { formatTimeRemaining } from "@/lib/marketUtils";

interface MultiOutcomeMarketCardProps {
  market: {
    marketId: string;
    statement: string;
    creator: string;
    closeTime: number;
    outcomes: string[];
    outcomeCount: number;
    isResolved: boolean;
    winningOutcomeIndex?: number;
    marketType: string;
  };
  probabilities?: number[]; // Probabilities for each outcome (0-10000)
}

export function MultiOutcomeMarketCard({
  market,
  probabilities = [],
}: MultiOutcomeMarketCardProps) {
  const isOpen = Date.now() < market.closeTime;

  return (
    <Link href={`/graph/${market.marketId}`} className="h-full">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        whileHover={{ scale: 1.02, y: -4 }}
        transition={{ duration: 0.2 }}
        className="h-full"
      >
        <Card className="glassmorphic hover:border-primary/50 transition-all cursor-pointer h-full flex flex-col !bg-background/60">
          <CardHeader className="pb-3">
            <MarketHeader
              statement={market.statement}
              creator={market.creator}
              isResolved={market.isResolved}
              isOpen={isOpen}
              marketType={market.marketType}
              outcomeCount={market.outcomeCount}
              outcomes={market.outcomes}
            />
          </CardHeader>

          <CardContent className="space-y-3 flex-1 flex flex-col">
            {market.isResolved ? (
              <ResolvedMarketDisplay
                isMultiOutcome={true}
                winningOutcomeIndex={market.winningOutcomeIndex}
                outcomes={market.outcomes}
              />
            ) : (
              <MultiOutcomeProbabilityDisplay
                outcomes={market.outcomes}
                probabilities={probabilities}
                isResolved={market.isResolved}
                winningOutcomeIndex={market.winningOutcomeIndex}
              />
            )}

            {/* Footer Info */}
            <div className="flex items-center justify-between pt-2 border-t border-border/50 mt-auto">
              <MarketTimeDisplay
                closeTime={market.closeTime}
                isResolved={market.isResolved}
              />
              <div className="text-xs text-muted-foreground">
                by {market.creator.slice(0, 6)}...{market.creator.slice(-4)}
              </div>
            </div>
          </CardContent>
        </Card>
      </motion.div>
    </Link>
  );
}
