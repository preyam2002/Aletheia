"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { motion } from "framer-motion";
import {
  useSignAndExecuteTransaction,
  useCurrentAccount,
} from "@mysten/dapp-kit";
import { Transaction } from "@mysten/sui/transactions";
import { PACKAGE_ID } from "@/lib/suiClient";
import { useToast } from "@/hooks/useToast";
import { extractTransactionError } from "@/lib/utils";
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
    resolveTime: number;
    outcomes: string[];
    outcomeCount: number;
    isResolved: boolean;
    winningOutcomeIndex?: number;
    marketType: string;
    category?: string;
  };
  probabilities?: number[]; // Probabilities for each outcome (0-10000)
  onRefresh?: () => void;
}

export function MultiOutcomeMarketCard({
  market,
  probabilities = [],
  onRefresh,
}: MultiOutcomeMarketCardProps) {
  const router = useRouter();
  const account = useCurrentAccount();
  const { mutate: signAndExecute } = useSignAndExecuteTransaction();
  const { showToast } = useToast();
  const [isRequestingResolution, setIsRequestingResolution] = useState(false);

  const isOpen = Date.now() < market.closeTime;
  const isClosed = Date.now() > market.closeTime;
  const canRequestResolution =
    isClosed && !market.isResolved && Date.now() >= market.resolveTime;

  const handleRequestResolution = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (!account) {
      showToast("Please connect your wallet", "error");
      return;
    }

    setIsRequestingResolution(true);

    const tx = new Transaction();
    // Clock object ID is 0x6 (well-known shared object in Sui)
    const CLOCK_OBJECT_ID = "0x6";
    tx.moveCall({
      target: `${PACKAGE_ID}::lmsr_market::request_resolution`,
      arguments: [
        tx.object(market.marketId),
        tx.object(CLOCK_OBJECT_ID), // Clock object
      ],
    });

    signAndExecute(
      { transaction: tx as any },
      {
        onSuccess: () => {
          showToast(
            "Resolution requested! Oracle will process shortly.",
            "success"
          );
          onRefresh?.();
        },
        onError: (error) => {
          console.error("Error requesting resolution:", error);
          const errorMessage = extractTransactionError(error);
          showToast(errorMessage, "error");
        },
        onSettled: () => {
          setIsRequestingResolution(false);
        },
      }
    );
  };

  const handleCardClick = (e: React.MouseEvent) => {
    // Don't navigate if clicking on interactive elements
    const target = e.target as HTMLElement;
    if (
      target.tagName === "BUTTON" ||
      target.tagName === "INPUT" ||
      target.tagName === "TEXTAREA" ||
      target.closest("button") ||
      target.closest("input") ||
      target.closest("textarea") ||
      target.closest('[role="button"]')
    ) {
      return;
    }
    router.push(`/market/${market.marketId}`);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={{ scale: 1.02, y: -4 }}
      transition={{ duration: 0.2 }}
      className="h-full"
    >
      <Card
        className="glassmorphic hover:border-primary/50 transition-all cursor-pointer h-full flex flex-col !bg-background/60"
        onClick={handleCardClick}
      >
        <CardHeader className="pb-3">
          <MarketHeader
            statement={market.statement}
            creator={market.creator}
            isResolved={market.isResolved}
            isOpen={isOpen}
            marketType={market.marketType}
            outcomeCount={market.outcomeCount}
            outcomes={market.outcomes}
            category={market.category}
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

          {/* Request Resolution Button */}
          {canRequestResolution && (
            <Button
              onClick={handleRequestResolution}
              disabled={!account || isRequestingResolution}
              className="w-full mt-3"
              variant="outline"
            >
              {isRequestingResolution ? (
                <span className="flex items-center justify-center gap-2">
                  <Spinner size="sm" />
                  Requesting...
                </span>
              ) : (
                "Request Resolution"
              )}
            </Button>
          )}

          {isClosed && !market.isResolved && !canRequestResolution && (
            <Card className="text-center py-3 px-4 bg-gray-800/50 border-gray-700/50 mt-3">
              <p className="text-sm text-foreground">
                {(() => {
                  const resolutionTimeRemaining = market.resolveTime - Date.now();
                  const resMinutes = Math.floor(resolutionTimeRemaining / (1000 * 60));
                  return resolutionTimeRemaining > 0 
                    ? `Resolution in ${resMinutes} mins`
                    : "Resolution pending...";
                })()}
              </p>
            </Card>
          )}

          {/* Footer Info */}
          <div className="flex items-center justify-between pt-2 border-t border-border/50 mt-auto">
            <MarketTimeDisplay
              closeTime={market.closeTime}
              resolveTime={market.resolveTime}
              isResolved={market.isResolved}
            />
          </div>
        </CardContent>
      </Card>
    </motion.div>
  );
}
