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
import { TrendingUp, TrendingDown, AlertCircle, CheckCircle2 } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useToast } from "@/hooks/useToast";
import { getTreasuryId } from "@/lib/fees";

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
  onRefresh?: () => void; // Callback to refresh market data after trades
}

export function MultiOutcomeTradingPanel({
  market,
  probabilities = [],
  userShares = {},
  onRefresh,
}: MultiOutcomeTradingPanelProps) {
  const account = useCurrentAccount();
  const { mutate: signAndExecute } = useSignAndExecuteTransaction();
  const { showToast } = useToast();

  const [selectedOutcome, setSelectedOutcome] = useState<number | null>(null);
  const [shareAmount, setShareAmount] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [mode, setMode] = useState<"buy" | "sell">("buy");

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

    const paymentSui = parseFloat(shareAmount);
    if (!shareAmount || paymentSui <= 0) {
      showToast("Please enter a valid amount", "error");
      return;
    }

    setIsSubmitting(true);

    try {
      // User specifies how much SUI to spend
      const paymentMist = Math.floor(paymentSui * 1_000_000_000);

      // Add buffer for fees (1%)
      // Contract calculates 0.3% fee, but we add extra buffer for rounding
      const totalWithFee = Math.floor(paymentMist * 1.01);

      const tx = new Transaction();
      const [paymentCoin] = tx.splitCoins(tx.gas, [tx.pure.u64(totalWithFee)]);

      // Set gas budget to prevent automatic budget calculation issues
      tx.setGasBudget(200_000_000); // 0.2 SUI

      const treasuryId = getTreasuryId();
      if (!treasuryId) {
        showToast("Treasury not configured. Please contact support.", "error");
        setIsSubmitting(false);
        return;
      }

      // Clock object ID is 0x6 (well-known shared object in Sui)
      const CLOCK_OBJECT_ID = "0x6";
      tx.moveCall({
        target: `${PACKAGE_ID}::lmsr_market::buy_shares`,
        arguments: [
          tx.object(market.marketId),
          tx.object(treasuryId),
          tx.object(CLOCK_OBJECT_ID), // Clock object
          tx.pure.u64(selectedOutcome),
          tx.pure.u64(paymentMist),
          paymentCoin,
        ],
      });

      signAndExecute(
        { transaction: tx },
        {
          onSuccess: () => {
            showToast(
              `Successfully bought shares for "${market.outcomes[selectedOutcome]}"`,
              "success"
            );
            setShareAmount("");
            setSelectedOutcome(null);
            setIsSubmitting(false);

            // Trigger refresh of market data
            setTimeout(() => {
              onRefresh?.();
            }, 2000); // Wait 2 seconds for event indexer to process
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

  const handleSellShares = async () => {
    if (!account || selectedOutcome === null) {
      showToast("Please select an outcome and connect your wallet", "error");
      return;
    }

    const sharesToSell = parseFloat(shareAmount);
    if (!shareAmount || sharesToSell <= 0) {
      showToast("Please enter a valid amount", "error");
      return;
    }

    const userSharesForOutcome = userShares[selectedOutcome] || 0;
    if (sharesToSell > userSharesForOutcome) {
      showToast(
        `Insufficient shares. You have ${userSharesForOutcome} shares for "${market.outcomes[selectedOutcome]}"`,
        "error"
      );
      return;
    }

    setIsSubmitting(true);

    try {
      // Convert shares amount to MIST (shares are in MIST in contract)
      const sharesMist = Math.floor(sharesToSell * 1_000_000_000);

      const tx = new Transaction();
      tx.setGasBudget(200_000_000); // 0.2 SUI

      const treasuryId = getTreasuryId();
      if (!treasuryId) {
        showToast("Treasury not configured. Please contact support.", "error");
        setIsSubmitting(false);
        return;
      }

      // Clock object ID is 0x6 (well-known shared object in Sui)
      const CLOCK_OBJECT_ID = "0x6";

      tx.moveCall({
        target: `${PACKAGE_ID}::lmsr_market::sell_shares`,
        arguments: [
          tx.object(market.marketId),
          tx.object(treasuryId),
          tx.object(CLOCK_OBJECT_ID), // Clock object
          tx.pure.u64(selectedOutcome),
          tx.pure.u64(sharesMist),
        ],
      });

      signAndExecute(
        { transaction: tx },
        {
          onSuccess: () => {
            showToast(
              `Successfully sold shares for "${market.outcomes[selectedOutcome]}"`,
              "success"
            );
            setShareAmount("");
            setSelectedOutcome(null);
            setIsSubmitting(false);

            // Trigger refresh of market data
            setTimeout(() => {
              onRefresh?.();
            }, 2000); // Wait 2 seconds for event indexer to process
          },
          onError: (error) => {
            console.error("Error selling shares:", error);
            showToast("Failed to sell shares: " + error.message, "error");
            setIsSubmitting(false);
          },
        }
      );
    } catch (error: any) {
      console.error("Error:", error);
      showToast("Failed to sell shares: " + error.message, "error");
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
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2">
            {mode === "buy" ? (
              <>
                <TrendingUp className="h-5 w-5" />
                Buy Shares
              </>
            ) : (
              <>
                <TrendingDown className="h-5 w-5" />
                Sell Shares
              </>
            )}
          </CardTitle>
        </div>
        <p className="text-sm text-muted-foreground mt-2">
          {mode === "buy"
            ? "Select an outcome and buy shares to participate"
            : "Select an outcome and sell your shares"}
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Buy/Sell Toggle */}
        <div className="flex gap-2 mb-4">
          <Button
            onClick={() => {
              setMode("buy");
              setShareAmount("");
            }}
            variant={mode === "buy" ? "default" : "secondary"}
            className="flex-1"
          >
            Buy
          </Button>
          <Button
            onClick={() => {
              setMode("sell");
              setShareAmount("");
            }}
            variant={mode === "sell" ? "default" : "secondary"}
            className="flex-1"
            disabled={Object.keys(userShares).length === 0}
          >
            Sell
          </Button>
        </div>
        {/* Outcome Selection */}
        <div className="space-y-2">
          <Label>
            {mode === "buy" ? "Select Outcome to Buy" : "Select Outcome to Sell"}
          </Label>
          <div className="grid gap-2">
            {market.outcomes.map((outcome, index) => {
              const probability = probabilities[index] || 0;
              const shares = userShares[index] || 0;
              const isSelected = selectedOutcome === index;
              const isDisabledForSell = mode === "sell" && shares === 0;

              return (
                <motion.button
                  key={index}
                  onClick={() => !isDisabledForSell && setSelectedOutcome(index)}
                  disabled={isDisabledForSell}
                  className={`p-3 rounded-lg border-2 text-left transition-all ${
                    isDisabledForSell
                      ? "border-border/30 bg-muted/10 opacity-50 cursor-not-allowed"
                      : isSelected
                      ? getOutcomeColor(index)
                      : "border-border bg-muted/30 hover:bg-muted/50"
                  }`}
                  whileHover={!isDisabledForSell ? { scale: 1.02 } : {}}
                  whileTap={!isDisabledForSell ? { scale: 0.98 } : {}}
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
                      {mode === "buy"
                        ? `You own: ${shares} shares`
                        : `Available: ${shares} shares`}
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
              <Label htmlFor="shareAmount">
                {mode === "buy" ? "Amount to spend (SUI)" : "Shares to sell"}
              </Label>
              <Input
                id="shareAmount"
                type="number"
                value={shareAmount}
                onChange={(e) => setShareAmount(e.target.value)}
                placeholder={
                  mode === "buy"
                    ? "Amount to spend (SUI)"
                    : `Shares to sell (max: ${userShares[selectedOutcome] || 0})`
                }
                disabled={isSubmitting}
                min="0"
                step={mode === "buy" ? "0.0001" : "1"}
                max={mode === "sell" ? userShares[selectedOutcome] : undefined}
              />
              <p className="text-xs text-muted-foreground">
                {mode === "buy" ? "Buying" : "Selling"} shares for:{" "}
                <strong>{market.outcomes[selectedOutcome]}</strong>
              </p>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Action Button */}
        <Button
          onClick={mode === "buy" ? handleBuyShares : handleSellShares}
          disabled={
            !account ||
            selectedOutcome === null ||
            !shareAmount ||
            isSubmitting
          }
          className={`w-full ${
            mode === "sell" ? "bg-orange-600 hover:bg-orange-700" : ""
          }`}
        >
          {isSubmitting
            ? "Processing..."
            : !account
            ? "Connect Wallet"
            : selectedOutcome === null
            ? "Select an Outcome"
            : mode === "buy"
            ? `Buy ${shareAmount || "0"} SUI of Shares`
            : `Sell ${shareAmount || "0"} Shares`}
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
