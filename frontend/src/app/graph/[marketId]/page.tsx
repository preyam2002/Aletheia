"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ProbabilityGraph } from "@/components/ProbabilityGraph";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { LoadingState } from "@/components/ui/loading-state";
import { ErrorState } from "@/components/ui/error-state";
import { Spinner } from "@/components/ui/spinner";
import {
  ArrowLeft,
  MessageSquare,
  TrendingUp,
  TrendingDown,
  BarChart3,
  Calendar,
  User,
  Star,
} from "lucide-react";
import { useProbabilityHistory } from "@/hooks/useProbabilityHistory";
import { CommentSection } from "@/components/CommentSection";
import { AIMarketAdvice } from "@/components/AIMarketAdvice";
import { MarketResolution } from "@/components/MarketResolution";
import { EarlyResolutionButton } from "@/components/EarlyResolutionButton";
import { motion, AnimatePresence } from "framer-motion";
import {
  withRetry,
  formatErrorMessage,
  extractTransactionError,
} from "@/lib/utils";
import {
  useSignAndExecuteTransaction,
  useCurrentAccount,
} from "@mysten/dapp-kit";
import { Transaction } from "@mysten/sui/transactions";
import { PACKAGE_ID } from "@/lib/suiClient";
import { useToast } from "@/hooks/useToast";
import { getTreasuryId, formatSuiAmount, mistToSui } from "@/lib/fees";
import { useFavoriteMarkets } from "@/hooks/useFavoriteMarkets";
import { useTransactionError } from "@/contexts/TransactionErrorContext";
import { MultiOutcomeTradingPanel } from "@/components/MultiOutcomeTradingPanel";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4001";

interface Market {
  id: string;
  marketId: string;
  statement: string;
  creator: string;
  createdAt: number;
  probabilityYes: number;
  qYes: number;
  qNo: number;
  liquidityParam: number;
  closeTime: number;
  resolveTime: number;
  isResolved?: boolean;
  outcome?: boolean;
  outcomeCount?: number;
  outcomes?: string[];
  winningOutcomeIndex?: number;
}

export default function GraphPage() {
  const params = useParams();
  const router = useRouter();
  const marketId = params.marketId as string;
  const [market, setMarket] = useState<Market | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const { data, loading: historyLoading, refetch: refetchProbabilityHistory } = useProbabilityHistory(
    marketId,
    500
  );

  // Trading state
  const account = useCurrentAccount();
  const { mutate: signAndExecute } = useSignAndExecuteTransaction();
  const { showToast } = useToast();
  const { showError: showTransactionError } = useTransactionError();
  const { toggleFavorite, isFavorite } = useFavoriteMarkets();
  const [buyAmount, setBuyAmount] = useState("");
  const [sellAmount, setSellAmount] = useState("");
  const [buyingSide, setBuyingSide] = useState<boolean>(true); // true = YES
  const [sellingSide, setSellingSide] = useState<boolean>(true); // true = YES
  const [isBuying, setIsBuying] = useState(false);
  const [isSelling, setIsSelling] = useState(false);

  // User position state
  const [userYesShares, setUserYesShares] = useState<number>(0);
  const [userNoShares, setUserNoShares] = useState<number>(0);
  const [isLoadingPosition, setIsLoadingPosition] = useState(false);

  // Multi-outcome market state
  const [outcomeProbabilities, setOutcomeProbabilities] = useState<number[]>([]);
  const [userOutcomeShares, setUserOutcomeShares] = useState<{ [key: number]: number }>({});

  const isFavorited = marketId ? isFavorite(marketId) : false;

  // Determine market type
  const isBinaryMarket = !market?.outcomeCount || market.outcomeCount === 2;
  const isMultiOutcomeMarket = market?.outcomeCount && market.outcomeCount > 2;

  const fetchMarket = async () => {
    setLoading(true);
    setError(null);
    try {
      // Fetch market data and current probability in parallel
      const [marketResponse, probResponse] = await Promise.all([
        withRetry(
          () => fetch(`${API_URL}/api/markets/${marketId}`),
          {
            maxAttempts: 3,
            delayMs: 1000,
            exponentialBackoff: true,
          }
        ),
        fetch(`${API_URL}/api/markets/${marketId}/probability/current`),
      ]);

      if (!marketResponse.ok) throw new Error("Failed to fetch market");
      const marketData = await marketResponse.json();

      // Add probability data if available
      if (probResponse.ok) {
        const probData = await probResponse.json();
        marketData.probabilityYes = probData.probabilityYes;
        marketData.qYes = probData.qYes;
        marketData.qNo = probData.qNo;
      } else {
        // Fallback to default if no probability data yet
        marketData.probabilityYes = 5000; // 50%
        marketData.qYes = 0;
        marketData.qNo = 0;
      }

      setMarket(marketData);
    } catch (err) {
      console.error("Error fetching market:", err);
      setError(formatErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const fetchUserPosition = async () => {
    if (!account || !marketId) {
      setUserYesShares(0);
      setUserNoShares(0);
      return;
    }

    setIsLoadingPosition(true);
    try {
      const response = await fetch(
        `${API_URL}/api/portfolio/${marketId}?address=${account.address}`
      );

      if (!response.ok) {
        if (response.status === 404) {
          // User has no positions
          setUserYesShares(0);
          setUserNoShares(0);
          return;
        }
        throw new Error("Failed to fetch user position");
      }

      const data = await response.json();
      const positions = data.positions || [];

      const yesPosition = positions.find((pos: any) => pos.position === "YES");
      const noPosition = positions.find((pos: any) => pos.position === "NO");

      setUserYesShares(yesPosition?.shares || 0);
      setUserNoShares(noPosition?.shares || 0);
    } catch (error) {
      console.error("Error fetching user position:", error);
      setUserYesShares(0);
      setUserNoShares(0);
    } finally {
      setIsLoadingPosition(false);
    }
  };

  const fetchOutcomeProbabilities = async () => {
    if (!market || !isMultiOutcomeMarket || !market.outcomeCount) return;

    try {
      // FIXME: Backend doesn't currently store outcome-specific probabilities
      // ProbabilitySnapshot model only stores probabilityYes/qYes/qNo for binary markets
      // For now, use equal probability distribution as fallback
      // TODO: Either:
      //   1. Extend backend to store/calculate outcome-specific probabilities
      //   2. Call the contract directly to get probabilities
      //   3. Calculate from trades/positions stored in database

      const equalProb = Math.round(10000 / market.outcomeCount);
      setOutcomeProbabilities(Array(market.outcomeCount).fill(equalProb));

      console.warn(
        `Multi-outcome market probabilities not yet fetched from backend. Using equal distribution (${equalProb / 100}% each)`
      );
    } catch (error) {
      console.error("Error fetching outcome probabilities:", error);
      // Set equal probability distribution as fallback
      if (market.outcomeCount) {
        const equalProb = Math.round(10000 / market.outcomeCount);
        setOutcomeProbabilities(Array(market.outcomeCount).fill(equalProb));
      }
    }
  };

  const fetchMultiOutcomeUserPositions = async () => {
    if (!account || !marketId || !isMultiOutcomeMarket || !market?.outcomeCount) {
      setUserOutcomeShares({});
      return;
    }

    setIsLoadingPosition(true);
    try {
      const response = await fetch(
        `${API_URL}/api/portfolio/${marketId}?address=${account.address}`
      );

      if (!response.ok) {
        if (response.status === 404) {
          // User has no positions
          setUserOutcomeShares({});
          return;
        }
        throw new Error("Failed to fetch user positions");
      }

      const data = await response.json();
      const positions = data.positions || [];

      // Map outcome names to indices and build shares object
      const sharesMap: { [key: number]: number } = {};
      positions.forEach((pos: any) => {
        const outcomeIndex = market.outcomes?.indexOf(pos.position);
        if (outcomeIndex !== undefined && outcomeIndex >= 0) {
          sharesMap[outcomeIndex] = pos.shares || 0;
        }
      });

      setUserOutcomeShares(sharesMap);
    } catch (error) {
      console.error("Error fetching multi-outcome user positions:", error);
      setUserOutcomeShares({});
    } finally {
      setIsLoadingPosition(false);
    }
  };

  useEffect(() => {
    if (marketId) {
      fetchMarket();
      fetchUserPosition();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [marketId, account]);

  // Fetch outcome-specific data for multi-outcome markets
  useEffect(() => {
    if (market && isMultiOutcomeMarket) {
      fetchOutcomeProbabilities();
      fetchMultiOutcomeUserPositions();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [market?.id, isMultiOutcomeMarket, account]);

  const currentYes =
    data.length > 0 ? data[data.length - 1].probabilityYes / 100 : 50;
  const currentNo =
    data.length > 0 ? (10000 - data[data.length - 1].probabilityYes) / 100 : 50;
  const change24h = data.length > 1 ? (data[data.length - 1].probabilityYes - data[0].probabilityYes) / 100 : 0;

  const isClosed = market ? Date.now() > market.closeTime : false;
  const isResolved = market?.isResolved || false;

  const handleBuy = () => {
    if (!account || !buyAmount) {
      showToast("Please connect wallet and enter amount", "error");
      return;
    }

    const paymentSui = parseFloat(buyAmount);
    if (paymentSui <= 0) {
      showToast("Please enter a valid amount", "error");
      return;
    }

    const treasuryId = getTreasuryId();
    if (!treasuryId) {
      showToast(
        "Treasury not configured. The ProtocolTreasury should have been created when the package was deployed. Please set NEXT_PUBLIC_TREASURY_ID in frontend/.env.local. To find it, check the deployment transaction on Sui Explorer or run: npx tsx scripts/find-treasury.ts",
        "error"
      );
      return;
    }

    // Validate treasury ID format
    if (!treasuryId.startsWith('0x') || treasuryId.length !== 66) {
      showToast(
        `Invalid treasury ID format. Expected a 64-character hex string starting with 0x, got: ${treasuryId.substring(0, 20)}...`,
        "error"
      );
      return;
    }

    setIsBuying(true);

    try {
      // Convert payment to MIST
      const paymentMist = Math.floor(paymentSui * 1_000_000_000);

      // Add buffer for fees (1%)
      // Contract calculates 0.3% fee, but we add extra buffer for rounding
      const totalWithFee = Math.floor(paymentMist * 1.01);

      const tx = new Transaction();
      const [coin] = tx.splitCoins(tx.gas, [tx.pure.u64(totalWithFee)]);

      // Set gas budget to prevent automatic budget calculation issues
      tx.setGasBudget(20_000_000); // 0.02 SUI

      // Log transaction details for debugging
      console.log('Buy transaction details:', {
        marketId,
        treasuryId,
        paymentSui: paymentSui.toFixed(9),
        paymentMist,
        buyingSide,
      });

      if (buyingSide) {
        tx.moveCall({
          target: `${PACKAGE_ID}::lmsr_market::buy_yes`,
          arguments: [
            tx.object(marketId),
            tx.object(treasuryId),
            tx.pure.u64(paymentMist),
            coin,
          ],
        });
      } else {
        tx.moveCall({
          target: `${PACKAGE_ID}::lmsr_market::buy_no`,
          arguments: [
            tx.object(marketId),
            tx.object(treasuryId),
            tx.pure.u64(paymentMist),
            coin,
          ],
        });
      }

      signAndExecute(
        { transaction: tx },
        {
          onSuccess: () => {
            showToast(
              `${buyingSide ? "YES" : "NO"} shares purchased!`,
              "success"
            );
            setBuyAmount("");

            // Poll for updated probability with retries
            // The event indexer polls every 5 seconds, so we need to wait and retry
            let retries = 0;
            const maxRetries = 6; // 6 * 1.5s = 9 seconds max wait
            const retryDelay = 1500; // 1.5 seconds between retries

            const pollForUpdate = async () => {
              try {
                // Fetch current probability
                const probResponse = await fetch(
                  `${API_URL}/api/markets/${marketId}/probability/current`
                );

                if (probResponse.ok) {
                  const probData = await probResponse.json();
                  const newProb = probData.probabilityYes;

                  // Check if probability has changed (or if this is the first trade)
                  const currentProb = market?.probabilityYes || 5000;
                  const hasChanged = Math.abs(newProb - currentProb) > 10; // 0.1% change threshold

                  if (hasChanged || retries === 0) {
                    // Probability updated or first check - refresh everything
                    fetchMarket();
                    refetchProbabilityHistory();
                    return; // Success, stop polling
                  }
                }

                // If no change yet and we have retries left, try again
                if (retries < maxRetries) {
                  retries++;
                  setTimeout(pollForUpdate, retryDelay);
                } else {
                  // Max retries reached, refresh anyway
                  console.warn("Max retries reached, refreshing with potentially stale data");
                  fetchMarket();
                  refetchProbabilityHistory();
                }
              } catch (error) {
                console.error("Error polling for probability update:", error);
                // On error, still try to refresh after a delay
                if (retries < maxRetries) {
                  retries++;
                  setTimeout(pollForUpdate, retryDelay);
                } else {
                  fetchMarket();
                  refetchProbabilityHistory();
                }
              }
            };

            // Start polling after initial delay
            setTimeout(pollForUpdate, 2000);

            // Refetch user position after successful purchase
            setTimeout(() => fetchUserPosition(), 3000);
          },
          onError: (error) => {
            console.error("Error buying shares:", error);
            showTransactionError(error, "Transaction Failed - Buy Shares");
          },
          onSettled: () => {
            setIsBuying(false);
          },
        }
      );
    } catch (error) {
      console.error("Error in handleBuy:", error);
      const errorMessage = error instanceof Error ? error.message : "Unknown error";
      showToast(`Failed to prepare transaction: ${errorMessage}`, "error");
      setIsBuying(false);
    }
  };

  const handleSell = () => {
    if (!account || !sellAmount) {
      showToast("Please connect wallet and enter amount", "error");
      return;
    }

    const amount = parseFloat(sellAmount);
    if (amount <= 0) {
      showToast("Please enter a valid amount", "error");
      return;
    }

    // Convert amount to MIST for contract call
    const amountMist = Math.floor(amount * 1_000_000_000);

    // Check if user has enough shares (userShares is in SUI, amount is in SUI)
    const userShares = sellingSide ? userYesShares : userNoShares;
    if (userShares < amount) {
      showToast(
        `Insufficient ${sellingSide ? "YES" : "NO"} shares. You have ${formatSuiAmount(userShares)} shares.`,
        "error"
      );
      return;
    }

    const treasuryId = getTreasuryId();
    if (!treasuryId) {
      showToast("Treasury not configured. Please contact support.", "error");
      return;
    }

    setIsSelling(true);

    const tx = new Transaction();
    tx.setGasBudget(20_000_000); // 0.02 SUI

    if (sellingSide) {
      tx.moveCall({
        target: `${PACKAGE_ID}::lmsr_market::sell_yes`,
        arguments: [
          tx.object(marketId),
          tx.object(treasuryId),
          tx.pure.u64(amountMist),
        ],
      });
    } else {
      tx.moveCall({
        target: `${PACKAGE_ID}::lmsr_market::sell_no`,
        arguments: [
          tx.object(marketId),
          tx.object(treasuryId),
          tx.pure.u64(amountMist),
        ],
      });
    }

    signAndExecute(
      { transaction: tx },
      {
        onSuccess: () => {
          showToast(
            `${sellingSide ? "YES" : "NO"} shares sold!`,
            "success"
          );
          setSellAmount("");

          // Refresh market and position data
          setTimeout(() => {
            fetchMarket();
            refetchProbabilityHistory();
            fetchUserPosition();
          }, 2000);
        },
        onError: (error) => {
          console.error("Error selling shares:", error);
          showTransactionError(error, "Transaction Failed - Sell Shares");
        },
        onSettled: () => {
          setIsSelling(false);
        },
      }
    );
  };

  const handleFavoriteToggle = () => {
    if (!marketId) return;
    toggleFavorite(marketId);
    showToast(
      isFavorited ? "Removed from favorites" : "Added to favorites",
      "success"
    );
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh]">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => router.back()}
          className="mb-4"
        >
          <ArrowLeft className="w-4 h-4 mr-2" />
          Back
        </Button>
        <LoadingState message="Loading market data..." size="lg" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh]">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => router.back()}
          className="mb-4"
        >
          <ArrowLeft className="w-4 h-4 mr-2" />
          Back
        </Button>
        <ErrorState
          title="Failed to Load Market"
          message={error}
          onRetry={fetchMarket}
          type={error.includes("network") ? "network" : "error"}
        />
      </div>
    );
  }

  if (!market) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh]">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => router.back()}
          className="mb-4"
        >
          <ArrowLeft className="w-4 h-4 mr-2" />
          Back
        </Button>
        <ErrorState
          title="Market Not Found"
          message="The requested market could not be found."
          type="error"
        />
      </div>
    );
  }

  return (
    <>
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="mb-6"
        >
          <div className="flex items-center justify-between gap-4 mb-4">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => router.back()}
            >
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back to Markets
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleFavoriteToggle}
              className="ml-auto"
            >
              <Star
                className={`w-5 h-5 ${
                  isFavorited ? "fill-yellow-400 text-yellow-400" : ""
                }`}
              />
            </Button>
          </div>
          <h1 className="text-3xl md:text-4xl font-bold bg-gradient-to-r from-blue-400 to-purple-600 bg-clip-text text-transparent">
            Market Analysis
          </h1>
        </motion.div>

        {/* Market Info Card */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.1 }}
        >
          <Card className="mb-6 shadow-xl2xl transition-shadow duration-300">
            <CardHeader>
              <CardTitle className="text-xl md:text-2xl font-bold">
                {market.statement}
              </CardTitle>
              <div className="flex flex-wrap gap-3 mt-3 text-sm text-muted-foreground">
                <div className="flex items-center gap-1">
                  <User className="w-4 h-4" />
                  <span>
                    {market.creator?.slice(0, 6)}...{market.creator?.slice(-4)}
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <Calendar className="w-4 h-4" />
                  <span>
                    {new Date(market.createdAt).toLocaleDateString()} at{" "}
                    {new Date(market.createdAt).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {[
                  {
                    label: "YES Probability",
                    value: `${currentYes.toFixed(1)}%`,
                    change:
                      change24h !== 0
                        ? `${change24h > 0 ? "+" : ""}${change24h.toFixed(1)}%`
                        : null,
                    icon: TrendingUp,
                    color: "text-green-500",
                    bgColor: "bg-green-500/10",
                  },
                  {
                    label: "NO Probability",
                    value: `${currentNo.toFixed(1)}%`,
                    icon: TrendingDown,
                    color: "text-red-500",
                    bgColor: "bg-red-500/10",
                  },
                  {
                    label: "Data Points",
                    value: data.length,
                    icon: BarChart3,
                    color: "text-blue-500",
                    bgColor: "bg-blue-500/10",
                  },
                ].map((stat, index) => {
                  const Icon = stat.icon;
                  return (
                    <motion.div
                      key={stat.label}
                      initial={{ opacity: 0, scale: 0.9 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{
                        duration: 0.4,
                        delay: 0.2 + index * 0.1,
                        ease: [0.22, 1, 0.36, 1] as any,
                      }}
                    >
                      <div className="p-4 rounded-lg transition-all duration-300 border border-border/50">
                        <div className="flex items-center justify-between mb-3">
                          <span className="text-sm text-muted-foreground">
                            {stat.label}
                          </span>
                          <div className={`p-2 rounded-lg ${stat.bgColor}`}>
                            <Icon className={`w-4 h-4 ${stat.color}`} />
                          </div>
                        </div>
                        <div className={`text-3xl font-bold ${stat.color}`}>
                          {stat.value}
                        </div>
                        {stat.change && (
                          <Badge
                            variant={change24h > 0 ? "default" : "destructive"}
                            className="mt-2"
                          >
                            {stat.change} change
                          </Badge>
                        )}
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        </motion.div>

        {/* User Position Card */}
        {account && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.15 }}
            className="mb-6"
          >
            <Card className="shadow-xl2xl transition-shadow duration-300">
              <CardHeader>
                <CardTitle className="text-lg font-bold">Your Position</CardTitle>
                <p className="text-sm text-muted-foreground mt-1">
                  Your current shares in this market
                </p>
              </CardHeader>
              <CardContent>
                {isLoadingPosition ? (
                  <div className="flex items-center justify-center py-8">
                    <Spinner size="md" />
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="p-4 rounded-lg border border-green-500/30 bg-green-500/5">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-sm font-medium text-muted-foreground">
                          YES Shares
                        </span>
                        <Badge variant="default" className="bg-green-600">
                          YES
                        </Badge>
                      </div>
                      <div className="text-2xl font-bold text-green-500">
                        {formatSuiAmount(userYesShares * (currentYes / 100))} SUI
                      </div>
                      {userYesShares > 0 && (
                        <div className="text-sm text-muted-foreground mt-1">
                          {formatSuiAmount(userYesShares)} shares
                        </div>
                      )}
                    </div>

                    <div className="p-4 rounded-lg border border-red-500/30 bg-red-500/5">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-sm font-medium text-muted-foreground">
                          NO Shares
                        </span>
                        <Badge variant="destructive" className="bg-red-600">
                          NO
                        </Badge>
                      </div>
                      <div className="text-2xl font-bold text-red-500">
                        {formatSuiAmount(userNoShares * (currentNo / 100))} SUI
                      </div>
                      {userNoShares > 0 && (
                        <div className="text-sm text-muted-foreground mt-1">
                          {formatSuiAmount(userNoShares)} shares
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </motion.div>
        )}

        {/* Trading Section */}
        {!isClosed && !isResolved && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.25 }}
            className="mb-6"
          >
            {isBinaryMarket ? (
              /* Binary Market Trading UI */
              <Card className="shadow-xl2xl transition-shadow duration-300">
                <CardHeader>
                  <CardTitle className="text-xl md:text-2xl font-bold">
                    Place a Trade
                  </CardTitle>
                  <p className="text-sm text-muted-foreground mt-1">
                    Buy YES or NO shares to participate in this market
                  </p>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    <div className="flex gap-2">
                      <Button
                        onClick={() => setBuyingSide(true)}
                        variant={buyingSide ? "default" : "secondary"}
                        className={`flex-1 min-h-12 text-base ${
                          buyingSide ? "bg-green-600 hover:bg-green-700" : ""
                        }`}
                      >
                        YES
                      </Button>
                      <Button
                        onClick={() => setBuyingSide(false)}
                        variant={!buyingSide ? "default" : "secondary"}
                        className={`flex-1 min-h-12 text-base ${
                          !buyingSide ? "bg-red-600 hover:bg-red-700" : ""
                        }`}
                      >
                        NO
                      </Button>
                    </div>

                    <div className="flex gap-2">
                      <Input
                        type="number"
                        value={buyAmount}
                        onChange={(e) => setBuyAmount(e.target.value)}
                        placeholder="Amount in SUI"
                        className="flex-1 min-h-12 text-base"
                        step="0.1"
                        min="0"
                        disabled={isBuying}
                      />
                      <Button
                        onClick={handleBuy}
                        disabled={!account || !buyAmount || isBuying}
                        className="min-h-12 px-6"
                      >
                        {isBuying ? (
                          <span className="flex items-center gap-2">
                            <Spinner size="sm" />
                            Buying...
                          </span>
                        ) : (
                          "Buy"
                        )}
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ) : (
              /* Multi-Outcome Market Trading UI */
              <MultiOutcomeTradingPanel
                market={{
                  marketId: market.id,
                  outcomes: market.outcomes || [],
                  outcomeCount: market.outcomeCount || 2,
                  isResolved: market.isResolved || false,
                  closeTime: market.closeTime,
                }}
                probabilities={outcomeProbabilities}
                userShares={userOutcomeShares}
                onRefresh={() => {
                  fetchMarket();
                  fetchOutcomeProbabilities();
                  fetchMultiOutcomeUserPositions();
                }}
              />
            )}
          </motion.div>
        )}

        {/* Sell Shares Section - Binary Markets Only */}
        {isBinaryMarket && !isClosed && !isResolved && account && (userYesShares > 0 || userNoShares > 0) && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.3 }}
          >
            <Card className="mb-6 shadow-xl2xl transition-shadow duration-300">
              <CardHeader>
                <CardTitle className="text-xl md:text-2xl font-bold">
                  Sell Your Shares
                </CardTitle>
                <p className="text-sm text-muted-foreground mt-1">
                  Sell your YES or NO shares back to the market
                </p>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  <div className="flex gap-2">
                    <Button
                      onClick={() => setSellingSide(true)}
                      variant={sellingSide ? "default" : "secondary"}
                      disabled={userYesShares === 0}
                      className={`flex-1 min-h-12 text-base ${
                        sellingSide ? "bg-green-600 hover:bg-green-700" : ""
                      }`}
                    >
                      YES ({formatSuiAmount(userYesShares)})
                    </Button>
                    <Button
                      onClick={() => setSellingSide(false)}
                      variant={!sellingSide ? "default" : "secondary"}
                      disabled={userNoShares === 0}
                      className={`flex-1 min-h-12 text-base ${
                        !sellingSide ? "bg-red-600 hover:bg-red-700" : ""
                      }`}
                    >
                      NO ({formatSuiAmount(userNoShares)})
                    </Button>
                  </div>

                  <div className="flex gap-2">
                    <Input
                      type="number"
                      value={sellAmount}
                      onChange={(e) => setSellAmount(e.target.value)}
                      placeholder="Amount of shares"
                      className="flex-1 min-h-12 text-base"
                      step="0.1"
                      min="0"
                      max={sellingSide ? userYesShares : userNoShares}
                      disabled={isSelling}
                    />
                    <Button
                      onClick={handleSell}
                      disabled={!account || !sellAmount || isSelling}
                      className="min-h-12 px-6 bg-orange-600 hover:bg-orange-700"
                    >
                      {isSelling ? (
                        <span className="flex items-center gap-2">
                          <Spinner size="sm" />
                          Selling...
                        </span>
                      ) : (
                        "Sell"
                      )}
                    </Button>
                  </div>

                  <p className="text-xs text-muted-foreground">
                    Available to sell: {formatSuiAmount(sellingSide ? userYesShares : userNoShares)} shares
                  </p>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        )}

        {/* Early Resolution Request */}
        {!isClosed && !isResolved && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.35 }}
            className="mb-6"
          >
            <Card className="shadow-xl2xl transition-shadow duration-300">
              <CardHeader>
                <CardTitle className="text-xl md:text-2xl font-bold">
                  Early Resolution
                </CardTitle>
                <p className="text-sm text-muted-foreground mt-1">
                  Request early market resolution if you have definitive evidence of the outcome
                </p>
              </CardHeader>
              <CardContent>
                <div className="flex items-center justify-center py-4">
                  <EarlyResolutionButton
                    marketId={marketId}
                    marketStatement={market.statement}
                    disabled={!account}
                  />
                </div>
                <p className="text-xs text-muted-foreground text-center mt-2">
                  A 1 SUI deposit is required. You will be refunded if the oracle approves your request.
                </p>
              </CardContent>
            </Card>
          </motion.div>
        )}

        {/* Market Resolution */}
        {isClosed && !isResolved && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.3 }}
            className="mb-6"
          >
            <MarketResolution
              marketId={marketId}
              marketStatement={market.statement}
            />
          </motion.div>
        )}

        {/* Probability Graph */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.4 }}
          className="mb-6"
        >
          <ProbabilityGraph marketId={marketId} data={data} loading={historyLoading} />
        </motion.div>

        {/* AI Market Advice */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.5 }}
          className="mb-6"
        >
          <AIMarketAdvice
            marketId={marketId}
            statement={market.statement}
            currentProbability={market.probabilityYes}
          />
        </motion.div>

        {/* Comments Section */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.55 }}
        >
          <Card className="shadow-xl2xl transition-shadow duration-300">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <MessageSquare className="w-5 h-5 text-primary" />
                Discussion
              </CardTitle>
              <p className="text-sm text-muted-foreground mt-1">
                Share your thoughts and analysis with the community
              </p>
            </CardHeader>
            <CardContent>
              <CommentSection marketId={marketId} />
            </CardContent>
          </Card>
        </motion.div>
    </>
  );
}
