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
  Target,
  Image as ImageIcon,
} from "lucide-react";
import { useProbabilityHistory } from "@/hooks/useProbabilityHistory";
import { CommentSection } from "@/components/CommentSection";
import { AIMarketAdvice } from "@/components/AIMarketAdvice";
// import { MarketResolution } from "@/components/MarketResolution";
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
import { PACKAGE_ID, SUPER_ADMIN_ADDRESS } from "@/lib/suiClient";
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
  // Media verification fields
  mediaBlobId?: string;
  metadataBlobId?: string;
  mediaType?: string;
}

export default function GraphPage() {
  const params = useParams();
  const router = useRouter();
  const marketId = params.marketId as string;
  const [market, setMarket] = useState<Market | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mediaUrl, setMediaUrl] = useState<string | null>(null);
  const [metadata, setMetadata] = useState<any | null>(null);

  const {
    data,
    loading: historyLoading,
    refetch: refetchProbabilityHistory,
  } = useProbabilityHistory(marketId, 100);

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
  const [isRedeeming, setIsRedeeming] = useState(false);

  // User position state
  const [userYesShares, setUserYesShares] = useState<number>(0);
  const [userNoShares, setUserNoShares] = useState<number>(0);
  const [userYesCost, setUserYesCost] = useState<number>(0);
  const [userNoCost, setUserNoCost] = useState<number>(0);
  const [userYesValue, setUserYesValue] = useState<number>(0);
  const [userNoValue, setUserNoValue] = useState<number>(0);
  const [userYesPnL, setUserYesPnL] = useState<number>(0);
  const [userNoPnL, setUserNoPnL] = useState<number>(0);
  const [isLoadingPosition, setIsLoadingPosition] = useState(false);

  // Multi-outcome market state
  const [outcomeProbabilities, setOutcomeProbabilities] = useState<number[]>(
    []
  );
  const [userOutcomeShares, setUserOutcomeShares] = useState<{
    [key: number]: { 
      shares: number; 
      totalCost: number;
      currentValue: number;
      unrealizedPnL: number;
    };
  }>({});
  const [userWinningShares, setUserWinningShares] = useState<number>(0);

  const isFavorited = marketId ? isFavorite(marketId) : false;

  // Determine market type
  const isBinaryMarket = !market?.outcomeCount || market.outcomeCount === 2;
  const isMultiOutcomeMarket = market?.outcomeCount && market.outcomeCount > 2;

  // Market status
  const isClosed = market ? Date.now() > market.closeTime : false;
  const isResolved = market?.isResolved || false;

  const fetchMarket = async () => {
    setLoading(true);
    setError(null);
    try {
      // Fetch market data only (probability history is fetched separately by useProbabilityHistory)
      const marketResponse = await withRetry(
        () => fetch(`${API_URL}/api/markets/${marketId}`),
        {
          maxAttempts: 3,
          delayMs: 1000,
          exponentialBackoff: true,
        }
      );

      if (!marketResponse.ok) throw new Error("Failed to fetch market");
      const marketData = await marketResponse.json();

      // Normalize market ID - ensure both id and marketId are set
      if (marketData.marketId && !marketData.id) {
        marketData.id = marketData.marketId;
      }
      if (marketData.id && !marketData.marketId) {
        marketData.marketId = marketData.id;
      }

      // Use the latest probability from the data hook if available
      // Otherwise fall back to market data or default
      if (data.length > 0) {
        const lastSnapshot = data[data.length - 1];
        marketData.probabilityYes = lastSnapshot.probabilityYes || 5000;
        marketData.qYes = lastSnapshot.qYes || 0;
        marketData.qNo = lastSnapshot.qNo || 0;
      } else {
        // Fallback to market data or default if no history yet
        if (!marketData.probabilityYes) {
          marketData.probabilityYes = 5000; // 50%
          marketData.qYes = 0;
          marketData.qNo = 0;
        }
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
      setUserYesCost(0);
      setUserNoCost(0);
      return;
    }

    setIsLoadingPosition(true);
    try {
      const response = await fetch(
        `${API_URL}/api/portfolio/${marketId}?address=${account.address}`
      );

      if (!response.ok) {
        if (response.status === 404) {
          setUserYesShares(0);
          setUserNoShares(0);
          setUserYesCost(0);
          setUserNoCost(0);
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
      setUserYesCost(yesPosition?.totalCost || 0);
      setUserNoCost(noPosition?.totalCost || 0);
      setUserYesValue(yesPosition?.currentValue || 0);
      setUserNoValue(noPosition?.currentValue || 0);
      setUserYesPnL(yesPosition?.unrealizedPnL || 0);
      setUserNoPnL(noPosition?.unrealizedPnL || 0);
    } catch (error) {
      console.error("Error fetching user position:", error);
      setUserYesShares(0);
      setUserNoShares(0);
      setUserYesCost(0);
      setUserNoCost(0);
      setUserYesValue(0);
      setUserNoValue(0);
      setUserYesPnL(0);
      setUserNoPnL(0);
    } finally {
      setIsLoadingPosition(false);
    }
  };

  const fetchOutcomeProbabilities = async () => {
    if (!market || !isMultiOutcomeMarket) return;

    // Ensure outcome count is consistent
    const outcomeCount = market.outcomeCount || market.outcomes?.length || 0;
    if (!outcomeCount) return;

    // Get probabilities from the latest probability history snapshot instead of making an extra API call
    if (data.length > 0) {
      const lastSnapshot = data[data.length - 1];

      if (
        lastSnapshot.outcomeProbabilities &&
        Array.isArray(lastSnapshot.outcomeProbabilities) &&
        lastSnapshot.outcomeProbabilities.length > 0
      ) {
        const probs = lastSnapshot.outcomeProbabilities;
        const sum = probs.reduce((a: number, b: number) => a + b, 0);

        console.log(
          `Setting outcome probabilities: Length ${probs.length} vs ${outcomeCount}, Sum ${sum}`
        );

        // Validate: Must have correct number of outcomes
        if (probs.length !== outcomeCount) {
          console.warn(
            `⚠️ Invalid probability data (length: ${probs.length} vs expected ${outcomeCount}). Falling back to equal distribution.`
          );
          const equalProb = Math.round(10000 / outcomeCount);
          setOutcomeProbabilities(Array(outcomeCount).fill(equalProb));
        } else {
          console.log("✅ Probability data valid. Setting state:", probs);
          setOutcomeProbabilities(probs);
        }
      } else {
        // No multi-outcome probability data, use equal distribution
        console.warn("No multi-outcome probability data found. Using equal distribution.");
        const equalProb = Math.round(10000 / outcomeCount);
        setOutcomeProbabilities(Array(outcomeCount).fill(equalProb));
      }
    } else {
      // No history data yet, use equal distribution
      const equalProb = Math.round(10000 / outcomeCount);
      setOutcomeProbabilities(Array(outcomeCount).fill(equalProb));
    }
  };

  const fetchMultiOutcomeUserPositions = async () => {
    if (
      !account ||
      !marketId ||
      !isMultiOutcomeMarket ||
      !market?.outcomeCount
    ) {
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

      // Map outcome indices to shares object
      const sharesMap: {
        [key: number]: {
          shares: number;
          totalCost: number;
          currentValue: number;
          unrealizedPnL: number;
        };
      } = {};
      positions.forEach((pos: any) => {
        // Use outcomeIndex from position data if available, otherwise look up by name
        let outcomeIndex = pos.outcomeIndex;
        if (outcomeIndex === undefined) {
          // Fallback: look up by outcome name for backward compatibility
          outcomeIndex = market.outcomes?.indexOf(pos.position);
        }

        if (outcomeIndex !== undefined && outcomeIndex >= 0) {
          sharesMap[outcomeIndex] = {
            shares: pos.shares || 0,
            totalCost: pos.totalCost || 0,
            currentValue: pos.currentValue || 0,
            unrealizedPnL: pos.unrealizedPnL || 0,
          };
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

  // Fetch media and metadata for media verification markets
  useEffect(() => {
    const fetchMediaData = async () => {
      if (!market) return;

      // Fetch media if available
      if (market.mediaBlobId) {
        const WALRUS_AGGREGATOR = process.env.NEXT_PUBLIC_WALRUS_AGGREGATOR || "https://aggregator.walrus-testnet.walrus.space";
        const mediaUrl = `${WALRUS_AGGREGATOR}/v1/blobs/${market.mediaBlobId}`;
        setMediaUrl(mediaUrl);
      }

      // Fetch metadata if available
      if (market.metadataBlobId) {
        try {
          const WALRUS_AGGREGATOR = process.env.NEXT_PUBLIC_WALRUS_AGGREGATOR || "https://aggregator.walrus-testnet.walrus.space";
          const response = await fetch(`${WALRUS_AGGREGATOR}/v1/blobs/${market.metadataBlobId}`);
          if (response.ok) {
            const metadataText = await response.text();
            const metadataJson = JSON.parse(metadataText);
            setMetadata(metadataJson);
          }
        } catch (error) {
          console.error("Error fetching metadata:", error);
        }
      }
    };

    fetchMediaData();
  }, [market?.mediaBlobId, market?.metadataBlobId]);

  // Fetch outcome-specific data for multi-outcome markets
  useEffect(() => {
    if (market && isMultiOutcomeMarket) {
      fetchOutcomeProbabilities();
      fetchMultiOutcomeUserPositions();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [market?.id, isMultiOutcomeMarket, account]);

  // Check for winning shares when market is resolved
  useEffect(() => {
    if (!market || !account || !isResolved) {
      setUserWinningShares(0);
      return;
    }

    if (isMultiOutcomeMarket && market.winningOutcomeIndex !== undefined) {
      // Multi-outcome market - check if user has shares in winning outcome
      const winningShares = userOutcomeShares[market.winningOutcomeIndex];
      if (winningShares && winningShares.shares > 0) {
        // Convert to MIST for consistency
        setUserWinningShares(Math.floor(winningShares.shares * 1_000_000_000));
      } else {
        setUserWinningShares(0);
      }
    } else if (isBinaryMarket && market.outcome !== undefined) {
      // Binary market - check YES or NO shares
      const winningShares = market.outcome ? userYesShares : userNoShares;
      if (winningShares > 0) {
        setUserWinningShares(Math.floor(winningShares * 1_000_000_000));
      } else {
        setUserWinningShares(0);
      }
    }
  }, [
    market,
    account,
    isResolved,
    isMultiOutcomeMarket,
    isBinaryMarket,
    userOutcomeShares,
    userYesShares,
    userNoShares,
  ]);

  // Calculate current probabilities - handle both binary and multi-outcome markets
  let currentYes = 50;
  let currentNo = 50;
  let change24h = 0;

  if (data.length > 0) {
    const lastData = data[data.length - 1];
    if (
      isMultiOutcomeMarket &&
      lastData.outcomeProbabilities &&
      lastData.outcomeProbabilities.length > 0
    ) {
      // Multi-outcome: use first outcome as "YES" equivalent for display
      currentYes = lastData.outcomeProbabilities[0] / 100;
      currentNo =
        lastData.outcomeProbabilities.length > 1
          ? lastData.outcomeProbabilities[1] / 100
          : 100 - currentYes;

      // Calculate change from first data point
      if (
        data.length > 1 &&
        data[0].outcomeProbabilities &&
        data[0].outcomeProbabilities.length > 0
      ) {
        const firstProb = data[0].outcomeProbabilities[0] / 100;
        change24h = currentYes - firstProb;
      }
    } else if (lastData.probabilityYes !== undefined) {
      // Binary market
      currentYes = lastData.probabilityYes / 100;
      currentNo = (10000 - lastData.probabilityYes) / 100;
      change24h =
        data.length > 1 && data[0].probabilityYes !== undefined
          ? (lastData.probabilityYes - data[0].probabilityYes) / 100
          : 0;
    }
  }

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
    if (!treasuryId.startsWith("0x") || treasuryId.length !== 66) {
      showToast(
        `Invalid treasury ID format. Expected a 64-character hex string starting with 0x, got: ${treasuryId.substring(
          0,
          20
        )}...`,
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
      
      // Set gas budget BEFORE splitting coins to ensure Sui knows how much gas we need
      // This prevents "InsufficientGas" errors when splitting from tx.gas
      // User must have enough balance to cover: payment amount + gas budget
      tx.setGasBudget(200_000_000); // 0.2 SUI for gas
      
      const [coin] = tx.splitCoins(tx.gas, [tx.pure.u64(totalWithFee)]);

      // Log transaction details for debugging
      console.log("Buy transaction details:", {
        marketId,
        treasuryId,
        paymentSui: paymentSui.toFixed(9),
        paymentMist,
        buyingSide,
      });

      // Clock object ID is 0x6 (well-known shared object in Sui)
      const CLOCK_OBJECT_ID = "0x6";

      if (buyingSide) {
        tx.moveCall({
          target: `${PACKAGE_ID}::lmsr_market::buy_yes`,
          arguments: [
            tx.object(marketId),
            tx.object(treasuryId),
            tx.object(CLOCK_OBJECT_ID), // Clock object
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
            tx.object(CLOCK_OBJECT_ID), // Clock object
            tx.pure.u64(paymentMist),
            coin,
          ],
        });
      }

      signAndExecute(
        { transaction: tx as any },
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
                  console.warn(
                    "Max retries reached, refreshing with potentially stale data"
                  );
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
      const errorMessage =
        error instanceof Error ? error.message : "Unknown error";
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
        `Insufficient ${
          sellingSide ? "YES" : "NO"
        } shares. You have ${formatSuiAmount(userShares)} shares.`,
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

    // Clock object ID is 0x6 (well-known shared object in Sui)
    const CLOCK_OBJECT_ID = "0x6";

    if (sellingSide) {
      tx.moveCall({
        target: `${PACKAGE_ID}::lmsr_market::sell_yes`,
        arguments: [
          tx.object(marketId),
          tx.object(treasuryId),
          tx.object(CLOCK_OBJECT_ID), // Clock object
          tx.pure.u64(amountMist),
        ],
      });
    } else {
      tx.moveCall({
        target: `${PACKAGE_ID}::lmsr_market::sell_no`,
        arguments: [
          tx.object(marketId),
          tx.object(treasuryId),
          tx.object(CLOCK_OBJECT_ID), // Clock object
          tx.pure.u64(amountMist),
        ],
      });
    }

    signAndExecute(
      { transaction: tx as any },
      {
        onSuccess: () => {
          showToast(`${sellingSide ? "YES" : "NO"} shares sold!`, "success");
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

  // DO NOT UNCOMMENT - Redeem Winning Shares functionality is disabled
  // const handleRedeem = () => {
  //   if (!account) {
  //     showToast("Please connect your wallet", "error");
  //     return;
  //   }

  //   if (!isResolved) {
  //     showToast("Market must be resolved before redeeming", "error");
  //     return;
  //   }

  //   if (userWinningShares === 0) {
  //     showToast("You have no winning shares to redeem", "error");
  //     return;
  //   }

  //   setIsRedeeming(true);

  //   const tx = new Transaction();
  //   tx.setGasBudget(20_000_000); // 0.02 SUI

  //   tx.moveCall({
  //     target: `${PACKAGE_ID}::lmsr_market::redeem`,
  //     arguments: [tx.object(marketId)],
  //   });

  //   signAndExecute(
  //     { transaction: tx },
  //     {
  //       onSuccess: () => {
  //         const sharesSui = (userWinningShares / 1_000_000_000).toFixed(4);
  //         showToast(`Successfully redeemed ${sharesSui} SUI!`, "success");
  //         setUserWinningShares(0);
  //         // Refresh data
  //         fetchMarket();
  //         if (isMultiOutcomeMarket) {
  //           fetchMultiOutcomeUserPositions();
  //         } else {
  //           fetchUserPosition();
  //         }
  //       },
  //       onError: (error) => {
  //         console.error("Error redeeming shares:", error);
  //         showTransactionError(error, "Transaction Failed - Redeem Shares");
  //       },
  //       onSettled: () => {
  //         setIsRedeeming(false);
  //       },
  //     }
  //   );
  // };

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
          <Button variant="ghost" size="sm" onClick={() => router.back()}>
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

          {/* Media Verification Section */}
          {(market.mediaBlobId || metadata) && (
            <CardContent className="border-t">
              <div className="space-y-4">
                <div className="flex items-center gap-2 text-purple-400">
                  <ImageIcon className="w-5 h-5" />
                  <h3 className="font-semibold">Media Verification Evidence</h3>
                </div>

                {mediaUrl && (
                  <div className="rounded-lg overflow-hidden border border-border/50">
                    <img
                      src={mediaUrl}
                      alt="Market evidence"
                      className="w-full h-auto max-h-96 object-contain bg-black/20"
                      onError={(e) => {
                        e.currentTarget.src = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='400' height='300'%3E%3Crect fill='%23222' width='400' height='300'/%3E%3Ctext fill='%23888' x='50%25' y='50%25' text-anchor='middle' dy='.3em'%3EImage failed to load%3C/text%3E%3C/svg%3E";
                      }}
                    />
                  </div>
                )}

                {metadata && (
                  <div className="bg-gray-800/30 rounded-lg p-4 text-sm">
                    <h4 className="font-semibold mb-2 text-muted-foreground">Metadata Analysis</h4>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      {metadata.filename && (
                        <div><span className="text-muted-foreground">Filename:</span> <span className="text-foreground">{metadata.filename}</span></div>
                      )}
                      {metadata.fileSize && (
                        <div><span className="text-muted-foreground">Size:</span> <span className="text-foreground">{(metadata.fileSize / 1024).toFixed(2)} KB</span></div>
                      )}
                      {metadata.dimensions && (
                        <div><span className="text-muted-foreground">Dimensions:</span> <span className="text-foreground">{metadata.dimensions.width}x{metadata.dimensions.height}</span></div>
                      )}
                      {metadata.mimeType && (
                        <div><span className="text-muted-foreground">Type:</span> <span className="text-foreground">{metadata.mimeType}</span></div>
                      )}
                      {metadata.hash?.sha256 && (
                        <div className="col-span-2"><span className="text-muted-foreground">SHA-256:</span> <span className="text-foreground font-mono text-xs truncate block">{metadata.hash.sha256}</span></div>
                      )}
                      {metadata.aiDetectionHints && (
                        <div className="col-span-2">
                          <span className="text-muted-foreground">AI Detection:</span>
                          <div className="mt-1 space-y-1">
                            {metadata.aiDetectionHints.isSuspicious && (
                              <Badge variant="outline" className="text-xs border-yellow-500/50 text-yellow-400">SUSPICIOUS</Badge>
                            )}
                            {metadata.aiDetectionHints.indicators && metadata.aiDetectionHints.indicators.length > 0 && (
                              <div className="text-xs text-muted-foreground mt-1">
                                {metadata.aiDetectionHints.indicators.join(", ")}
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </CardContent>
          )}

          {!isMultiOutcomeMarket && (
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {
                  // Binary Market Display
                  [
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
                    change: null, // Only show change on YES for simplicity or calculate for NO too
                    icon: TrendingDown,
                    color: "text-red-500",
                    bgColor: "bg-red-500/10",
                  },
                  {
                    label: "Data Points",
                    value: data.length,
                    change: null,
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
                })
                }
              </div>
            </CardContent>
          )}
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
              ) : isMultiOutcomeMarket ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {Object.entries(userOutcomeShares).map(
                    ([indexStr, position]) => {
                      const index = parseInt(indexStr);
                      const outcomeName =
                        market.outcomes?.[index] || `Outcome ${index + 1}`;
                      const shares = position.shares;
                      const totalCost = position.totalCost;
                      const currentProbability =
                        (outcomeProbabilities[index] || 0) / 100;
                      const currentValue = position.currentValue || 0;
                      const profitLoss = position.unrealizedPnL || 0;
                      const profitLossPercent =
                        totalCost > 0 ? (profitLoss / totalCost) * 100 : 0;

                      // Simple color cycling for border/bg
                      const colors = [
                        "border-blue-500/30 bg-blue-500/5",
                        "border-purple-500/30 bg-purple-500/5",
                        "border-orange-500/30 bg-orange-500/5",
                        "border-pink-500/30 bg-pink-500/5",
                        "border-cyan-500/30 bg-cyan-500/5",
                      ];
                      const colorClass = colors[index % colors.length];
                      // Extract base color for text (e.g., text-blue-600)
                      const baseColor = colorClass.includes("blue")
                        ? "text-blue-600"
                        : colorClass.includes("purple")
                        ? "text-purple-600"
                        : colorClass.includes("orange")
                        ? "text-orange-600"
                        : colorClass.includes("pink")
                        ? "text-pink-600"
                        : "text-cyan-600";

                      return (
                        <div
                          key={index}
                          className={`rounded-lg border ${colorClass} overflow-hidden`}
                        >
                          <div
                            className={`px-4 py-3 border-b ${colorClass
                              .split(" ")[0]
                              .replace("/30", "/20")} bg-white/5`}
                          >
                            <div className="flex items-center justify-between">
                              <h3
                                className="font-semibold text-base truncate max-w-[150px]"
                                title={outcomeName}
                              >
                                {outcomeName}
                              </h3>
                              <div className="text-right">
                                <div className="text-xs text-muted-foreground">
                                  Probability
                                </div>
                                <div
                                  className={`text-lg font-bold ${baseColor}`}
                                >
                                  {currentProbability.toFixed(1)}%
                                </div>
                              </div>
                            </div>
                          </div>
                          <div className="p-4">
                            {shares > 0 ? (
                              <div className="space-y-4">
                                {/* Current Value - Main Display */}
                                <div className="bg-white/50 dark:bg-white/5 rounded-lg p-3">
                                  <div className="text-xs text-muted-foreground mb-1 font-medium">
                                    CURRENT VALUE
                                  </div>
                                  <div
                                    className={`text-3xl font-bold ${baseColor}`}
                                  >
                                    {formatSuiAmount(currentValue)}{" "}
                                    <span className="text-base text-muted-foreground">
                                      SUI
                                    </span>
                                  </div>
                                </div>

                                {/* P/L */}
                                {totalCost > 0 && (
                                  <div>
                                    <div className="text-xs text-muted-foreground font-medium mb-1">
                                      PROFIT / LOSS
                                    </div>
                                    <div className="flex items-baseline gap-2">
                                      <span
                                        className={`text-xl font-bold ${
                                          profitLoss >= 0
                                            ? "text-green-600"
                                            : "text-red-600"
                                        }`}
                                      >
                                        {profitLoss >= 0 ? "+" : ""}
                                        {formatSuiAmount(profitLoss)}
                                      </span>
                                      <span
                                        className={`text-sm ${
                                          profitLoss >= 0
                                            ? "text-green-600"
                                            : "text-red-600"
                                        }`}
                                      >
                                        ({profitLossPercent.toFixed(1)}%)
                                      </span>
                                    </div>
                                  </div>
                                )}

                                {/* Details Grid */}
                                <div
                                  className={`grid grid-cols-2 gap-3 pt-2 border-t ${colorClass
                                    .split(" ")[0]
                                    .replace("/30", "/20")}`}
                                >
                                  <div>
                                    <div className="text-xs text-muted-foreground mb-1 font-medium">
                                      SHARES HELD
                                    </div>
                                    <div className="text-sm font-medium">
                                      {formatSuiAmount(shares)}
                                    </div>
                                  </div>
                                  <div>
                                    <div className="text-xs text-muted-foreground mb-1 font-medium">
                                      INVESTED
                                    </div>
                                    <div className="text-sm font-medium">
                                      {formatSuiAmount(totalCost)} SUI
                                    </div>
                                  </div>
                                  <div>
                                    <div className="text-xs text-muted-foreground mb-1 font-medium">
                                      AVG ENTRY
                                    </div>
                                    <div className="text-sm font-medium">
                                      {formatSuiAmount(totalCost / shares)}
                                    </div>
                                  </div>
                                  <div>
                                    <div className="text-xs text-muted-foreground mb-1 font-medium">
                                      CURRENT PRICE
                                    </div>
                                    <div className="text-sm font-medium">
                                      {(currentProbability / 100).toFixed(4)}
                                    </div>
                                  </div>
                                </div>
                              </div>
                            ) : (
                              <div className="py-8 text-center text-muted-foreground">
                                <div className="text-sm">No shares held</div>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    }
                  )}
                  {Object.keys(userOutcomeShares).length === 0 && (
                    <div className="col-span-full text-center py-8 text-muted-foreground">
                      You don&apos;t have any positions in this market yet.
                    </div>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* YES Position Card */}
                  <div className="rounded-lg border border-green-500/30 bg-green-500/5 overflow-hidden">
                    <div className="bg-green-600/10 px-4 py-3 border-b border-green-500/20">
                      <div className="flex items-center justify-between">
                        <h3 className="font-semibold text-base">
                          YES Position
                        </h3>
                        <div className="text-right">
                          <div className="text-xs text-muted-foreground">
                            Probability
                          </div>
                          <div className="text-lg font-bold text-green-600">
                            {currentYes.toFixed(1)}%
                          </div>
                        </div>
                      </div>
                    </div>
                    <div className="p-4">
                      {userYesShares > 0 ? (
                        <div className="space-y-4">
                          {/* Current Value - Main Display */}
                          <div className="bg-white/50 dark:bg-white/5 rounded-lg p-3">
                            <div className="text-xs text-muted-foreground mb-1 font-medium">
                              CURRENT VALUE
                            </div>
                            <div className="text-3xl font-bold text-green-600">
                                  {formatSuiAmount(userYesValue)}{" "}
                                  <span className="text-base text-muted-foreground">
                                    SUI
                                  </span>
                                </div>
                              </div>

                              {/* P/L */}
                              {userYesCost > 0 && (
                                <div>
                                  <div className="text-xs text-muted-foreground font-medium mb-1">
                                    PROFIT / LOSS
                                  </div>
                                  <div className="flex items-baseline gap-2">
                                    <span
                                      className={`text-xl font-bold ${
                                        userYesPnL >= 0
                                          ? "text-green-600"
                                          : "text-red-600"
                                      }`}
                                    >
                                      {userYesPnL >= 0 ? "+" : ""}
                                      {formatSuiAmount(userYesPnL)}
                                </span>
                                <span
                                  className={`text-sm ${
                                    userYesShares * (currentYes / 100) -
                                      userYesCost >=
                                    0
                                      ? "text-green-600"
                                      : "text-red-600"
                                  }`}
                                >
                                      (
                                      {userYesCost > 0
                                        ? ((userYesPnL / userYesCost) * 100).toFixed(1)
                                        : "0"}
                                      %)
                                </span>
                              </div>
                            </div>
                          )}

                          {/* Details Grid */}
                          <div className="grid grid-cols-2 gap-3 pt-2 border-t border-green-500/20">
                            <div>
                              <div className="text-xs text-muted-foreground mb-1 font-medium">
                                SHARES HELD
                              </div>
                              <div className="text-sm font-medium">
                                {formatSuiAmount(userYesShares)}
                              </div>
                            </div>
                            <div>
                              <div className="text-xs text-muted-foreground mb-1 font-medium">
                                INVESTED
                              </div>
                              <div className="text-sm font-medium">
                                {formatSuiAmount(userYesCost)} SUI
                              </div>
                            </div>
                            <div>
                              <div className="text-xs text-muted-foreground mb-1 font-medium">
                                AVG ENTRY
                              </div>
                              <div className="text-sm font-medium">
                                {userYesShares > 0
                                  ? formatSuiAmount(userYesCost / userYesShares)
                                  : "0"}
                              </div>
                            </div>
                            <div>
                              <div className="text-xs text-muted-foreground mb-1 font-medium">
                                CURRENT PRICE
                              </div>
                              <div className="text-sm font-medium">
                                {(currentYes / 100).toFixed(4)}
                              </div>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="py-8 text-center text-muted-foreground">
                          <div className="text-sm">No YES shares held</div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* NO Position Card */}
                  <div className="rounded-lg border border-red-500/30 bg-red-500/5 overflow-hidden">
                    <div className="bg-red-600/10 px-4 py-3 border-b border-red-500/20">
                      <div className="flex items-center justify-between">
                        <h3 className="font-semibold text-base">NO Position</h3>
                        <div className="text-right">
                          <div className="text-xs text-muted-foreground">
                            Probability
                          </div>
                          <div className="text-lg font-bold text-red-600">
                            {currentNo.toFixed(1)}%
                          </div>
                        </div>
                      </div>
                    </div>
                    <div className="p-4">
                      {userNoShares > 0 ? (
                        <div className="space-y-4">
                          {/* Current Value - Main Display */}
                          <div className="bg-white/50 dark:bg-white/5 rounded-lg p-3">
                            <div className="text-xs text-muted-foreground mb-1 font-medium">
                              CURRENT VALUE
                            </div>
                            <div className="text-3xl font-bold text-red-600">
                              {formatSuiAmount(userNoValue)}{" "}
                              <span className="text-base text-muted-foreground">
                                SUI
                              </span>
                            </div>
                          </div>

                          {/* P/L */}
                          {userNoCost > 0 && (
                            <div>
                              <div className="text-xs text-muted-foreground font-medium mb-1">
                                PROFIT / LOSS
                              </div>
                              <div className="flex items-baseline gap-2">
                                <span
                                  className={`text-xl font-bold ${
                                    userNoPnL >= 0
                                      ? "text-green-600"
                                      : "text-red-600"
                                  }`}
                                >
                                  {userNoPnL >= 0 ? "+" : ""}
                                  {formatSuiAmount(userNoPnL)}
                                </span>
                                <span
                                  className={`text-sm ${
                                    userNoShares * (currentNo / 100) -
                                      userNoCost >=
                                    0
                                      ? "text-green-600"
                                      : "text-red-600"
                                  }`}
                                >
                                  (
                                  {userNoCost > 0
                                    ? ((userNoPnL / userNoCost) * 100).toFixed(1)
                                    : "0"}
                                  %)
                                </span>
                              </div>
                            </div>
                          )}

                          {/* Details Grid */}
                          <div className="grid grid-cols-2 gap-3 pt-2 border-t border-red-500/20">
                            <div>
                              <div className="text-xs text-muted-foreground mb-1 font-medium">
                                SHARES HELD
                              </div>
                              <div className="text-sm font-medium">
                                {formatSuiAmount(userNoShares)}
                              </div>
                            </div>
                            <div>
                              <div className="text-xs text-muted-foreground mb-1 font-medium">
                                INVESTED
                              </div>
                              <div className="text-sm font-medium">
                                {formatSuiAmount(userNoCost)} SUI
                              </div>
                            </div>
                            <div>
                              <div className="text-xs text-muted-foreground mb-1 font-medium">
                                AVG ENTRY
                              </div>
                              <div className="text-sm font-medium">
                                {userNoShares > 0
                                  ? formatSuiAmount(userNoCost / userNoShares)
                                  : "0"}
                              </div>
                            </div>
                            <div>
                              <div className="text-xs text-muted-foreground mb-1 font-medium">
                                CURRENT PRICE
                              </div>
                              <div className="text-sm font-medium">
                                {(currentNo / 100).toFixed(4)}
                              </div>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="py-8 text-center text-muted-foreground">
                          <div className="text-sm">No NO shares held</div>
                        </div>
                      )}
                    </div>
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
            <>
              {/* Binary Market Trading UI */}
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
            </>
          ) : (
            <>
              {/* Multi-Outcome Market Trading UI */}
              <MultiOutcomeTradingPanel
                market={{
                  marketId: market.marketId || market.id,
                  outcomes: market.outcomes || [],
                  outcomeCount: market.outcomeCount || 2,
                  isResolved: market.isResolved || false,
                  closeTime: market.closeTime,
                }}
                probabilities={outcomeProbabilities}
                userShares={Object.fromEntries(
                  Object.entries(userOutcomeShares).map(([k, v]) => [
                    k,
                    v.shares,
                  ])
                )}
                onRefresh={() => {
                  fetchMarket();
                  fetchOutcomeProbabilities();
                  fetchMultiOutcomeUserPositions();
                }}
              />
            </>
          )}
        </motion.div>
      )}

      {/* Sell Shares Section - Binary Markets Only */}
      {isBinaryMarket &&
        !isClosed &&
        !isResolved &&
        account &&
        (userYesShares > 0 || userNoShares > 0) && (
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
                    Available to sell:{" "}
                    {formatSuiAmount(
                      sellingSide ? userYesShares : userNoShares
                    )}{" "}
                    shares
                  </p>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        )}

      {/* Early Resolution Request - Only for Super Admin */}
      {!isClosed && !isResolved && account?.address === SUPER_ADMIN_ADDRESS && (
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
                Request early market resolution if you have definitive evidence
                of the outcome
              </p>
            </CardHeader>
            <CardContent>
              <div className="flex items-center justify-center py-4">
                <EarlyResolutionButton
                  marketId={marketId}
                  marketStatement={market.statement}
                  resolveTime={market.resolveTime}
                  disabled={!account}
                />
              </div>
              <p className="text-xs text-muted-foreground text-center mt-2">
                A 1 SUI deposit is required. You will be refunded if the oracle
                approves your request.
              </p>
            </CardContent>
          </Card>
        </motion.div>
      )}

      {/* DO NOT UNCOMMENT - Redeem Winning Shares functionality is disabled */}
      {/* {isResolved && account && userWinningShares > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.3 }}
          className="mb-6"
        >
          <Card className="shadow-xl2xl transition-shadow duration-300 border-green-500/30">
            <CardHeader>
              <CardTitle className="text-xl md:text-2xl font-bold flex items-center gap-2">
                <Target className="w-6 h-6 text-green-500" />
                Redeem Winning Shares
              </CardTitle>
              <p className="text-sm text-muted-foreground mt-1">
                {isMultiOutcomeMarket
                  ? `Congratulations! You can redeem your winning shares for ${
                      market.outcomes?.[market.winningOutcomeIndex || 0] ||
                      "the winning outcome"
                    }.`
                  : `Congratulations! You can redeem your ${
                      market.outcome ? "YES" : "NO"
                    } shares.`}
              </p>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <div className="flex items-center justify-between p-4 bg-green-500/10 rounded-lg border border-green-500/20">
                  <div>
                    <p className="text-sm text-muted-foreground mb-1">
                      Winning Shares
                    </p>
                    <p className="text-2xl font-bold text-green-600">
                      {(userWinningShares / 1_000_000_000).toFixed(4)} SUI
                    </p>
                  </div>
                  <Button
                    onClick={handleRedeem}
                    disabled={isRedeeming}
                    className="bg-green-600 hover:bg-green-700 min-h-12 px-6"
                  >
                    {isRedeeming ? (
                      <span className="flex items-center gap-2">
                        <Spinner size="sm" />
                        Redeeming...
                      </span>
                    ) : (
                      `Redeem ${(userWinningShares / 1_000_000_000).toFixed(
                        4
                      )} SUI`
                    )}
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground text-center">
                  Winning shares are redeemable 1:1 for SUI
                </p>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      )} */}

      {/* Market Resolution - Commented out for now */}
      {/* {isClosed && !isResolved && (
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
        )} */}

      {/* Probability Graph */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.4 }}
        className="mb-6"
      >
        <ProbabilityGraph
          marketId={marketId}
          data={data}
          loading={historyLoading}
          outcomes={market.outcomes}
          outcomeCount={market.outcomeCount}
        />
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
          currentProbability={
            isMultiOutcomeMarket && outcomeProbabilities.length > 0
              ? Math.max(...outcomeProbabilities) // Use highest probability for multi-outcome
              : market.probabilityYes || 5000
          }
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
