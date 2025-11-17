"use client";

import { useState } from "react";
import { useCurrentAccount, useSignAndExecuteTransaction } from "@mysten/dapp-kit";
import { Transaction } from "@mysten/sui/transactions";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Progress } from "@/components/ui/progress";
import { TrendingUp, AlertCircle, CheckCircle2 } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useToast } from "@/hooks/useToast";

const PACKAGE_ID = process.env.NEXT_PUBLIC_PACKAGE_ID || "";

interface MultiOutcomeTradingPanelProps {
  market: {
    marketId: string;
    outcomes: string[];
    outcomeCount: number;
    isResolved: boolean;
    closeTime: number;
  };
  probabilities?: number[]; // 0-10000
  userShares?: { [outcomeIndex: number]: number }; // User's shares for each outcome
}

export function MultiOutcomeTradingPanel({
  market,
  probabilities = [],
  userShares = {},
}: MultiOutcomeTradingPanelProps) {
  const account = useCurrentAccount();
  const { mutate: signAndExecute } = useSignAndExecuteTransaction();
  const { showToast } = useToast();

  const [selectedOutcome, setSelectedOutcome] = useState<number | null>(null);
  const [shareAmount, setShareAmount] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isMarketOpen = Date.now() < market.closeTime && !market.isResolved;

  const formatProbability = (prob: number): string => {
    return `${(prob / 100).toFixed(1)}%`;
  };

  const getOutcomeColor = (index: number): string => {
    const colors = [
      "border-blue-500 bg-blue-500/10",
      "border-green-500 bg-green-500/10",
      "border-purple-500 bg-purple-500/10",
      "border-orange-500 bg-orange-500/10",
      "border-pink-500 bg-pink-500/10",
      "border-yellow-500 bg-yellow-500/10",
      "border-red-500 bg-red-500/10",
      "border-cyan-500 bg-cyan-500/10",
      "border-indigo-500 bg-indigo-500/10",
      "border-teal-500 bg-teal-500/10",
    ];
    return colors[index % colors.length];
  };

  const handleBuyShares = async () => {
    if (!account || selectedOutcome === null) {
      showToast("Please select an outcome and connect your wallet", "error");
      return;
    }

    if (!shareAmount || parseFloat(shareAmount) <= 0) {
      showToast("Please enter a valid share amount", "error");
      return;
    }

    setIsSubmitting(true);

    try {
      const tx = new Transaction();

      // Estimate cost (simplified - actual cost calculated on-chain)
      const estimatedCost = Math.floor(parseFloat(shareAmount) * 1_000_000_000); // 1 SUI per share estimate
      const [paymentCoin] = tx.splitCoins(tx.gas, [tx.pure.u64(estimatedCost)]);

      // Set gas budget to prevent automatic budget calculation issues
      tx.setGasBudget(20_000_000); // 0.02 SUI

      tx.moveCall({
        target: `${PACKAGE_ID}::multi_outcome_lmsr::buy_shares`,
        arguments: [
          tx.object(market.marketId),
          tx.pure.u64(selectedOutcome),
          tx.pure.u64(Math.floor(parseFloat(shareAmount))),
          paymentCoin,
        ],
      });

      signAndExecute(
        { transaction: tx },
        {
          onSuccess: () => {
            showToast(
              `Successfully purchased ${shareAmount} shares for "${market.outcomes[selectedOutcome]}"`,
              "success"
            );
            setShareAmount("");
            setSelectedOutcome(null);
            setIsSubmitting(false);
          },
          onError: (error) => {
            console.error("Error buying shares:", error);
            showToast("Failed to buy shares: " + error.message, "error");
            setIsSubmitting(false);
          },
        }
      );
    } catch (error: any) {
      console.error("Error:", error);
      showToast("Failed to buy shares: " + error.message, "error");
      setIsSubmitting(false);
    }
  };

  if (!isMarketOpen) {
    return (
      <Card className="glassmorphic">
        <CardContent className="p-6">
          <Alert>
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>
              {market.isResolved
                ? "This market has been resolved. Trading is closed."
                : "This market has closed. Trading is no longer available."}
            </AlertDescription>
          </Alert>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="glassmorphic">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <TrendingUp className="h-5 w-5" />
          Trade Outcomes
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          Select an outcome and buy shares to participate
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Outcome Selection */}
        <div className="space-y-2">
          <Label>Select Outcome</Label>
          <div className="grid gap-2">
            {market.outcomes.map((outcome, index) => {
              const probability = probabilities[index] || 0;
              const shares = userShares[index] || 0;
              const isSelected = selectedOutcome === index;

              return (
                <motion.button
                  key={index}
                  onClick={() => setSelectedOutcome(index)}
                  className={`p-3 rounded-lg border-2 text-left transition-all ${
                    isSelected
                      ? getOutcomeColor(index)
                      : "border-border bg-muted/30 hover:bg-muted/50"
                  }`}
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                >
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      {isSelected && (
                        <CheckCircle2 className="h-4 w-4 text-primary" />
                      )}
                      <span className="font-medium">{outcome}</span>
                    </div>
                    <span className="text-sm font-data font-semibold">
                      {formatProbability(probability)}
                    </span>
                  </div>
                  <Progress
                    value={probability / 100}
                    className="h-1.5 mb-2"
                  />
                  {shares > 0 && (
                    <div className="text-xs text-muted-foreground">
                      You own: {shares} shares
                    </div>
                  )}
                </motion.button>
              );
            })}
          </div>
        </div>

        {/* Share Amount Input */}
        <AnimatePresence>
          {selectedOutcome !== null && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="space-y-2"
            >
              <Label htmlFor="shareAmount">Number of Shares</Label>
              <Input
                id="shareAmount"
                type="number"
                value={shareAmount}
                onChange={(e) => setShareAmount(e.target.value)}
                placeholder="Enter amount"
                disabled={isSubmitting}
                min="1"
                step="1"
              />
              <p className="text-xs text-muted-foreground">
                Buying shares for: <strong>{market.outcomes[selectedOutcome]}</strong>
              </p>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Buy Button */}
        <Button
          onClick={handleBuyShares}
          disabled={
            !account ||
            selectedOutcome === null ||
            !shareAmount ||
            isSubmitting
          }
          className="w-full"
        >
          {isSubmitting
            ? "Processing..."
            : !account
            ? "Connect Wallet"
            : selectedOutcome === null
            ? "Select an Outcome"
            : `Buy ${shareAmount || "0"} Shares`}
        </Button>

        {/* User's Current Positions */}
        {Object.keys(userShares).length > 0 && (
          <div className="pt-4 border-t border-border/50">
            <h4 className="text-sm font-semibold mb-2">Your Positions</h4>
            <div className="space-y-1">
              {Object.entries(userShares).map(([index, shares]) => (
                <div
                  key={index}
                  className="flex items-center justify-between text-sm"
                >
                  <span className="text-muted-foreground">
                    {market.outcomes[parseInt(index)]}
                  </span>
                  <span className="font-data font-semibold">{shares} shares</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
