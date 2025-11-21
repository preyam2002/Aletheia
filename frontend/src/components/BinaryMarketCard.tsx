"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  useSignAndExecuteTransaction,
  useCurrentAccount,
} from "@mysten/dapp-kit";
import { Transaction } from "@mysten/sui/transactions";
import { PACKAGE_ID } from "@/lib/suiClient";
import { Market } from "@/hooks/useMarkets";
import { useToast } from "@/hooks/useToast";
import { extractTransactionError } from "@/lib/utils";
import { calculateTotalCost, getTreasuryId, formatSuiAmount, mistToSui } from "@/lib/fees";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Spinner } from "@/components/ui/spinner";
import { EarlyResolutionForm } from "./EarlyResolutionForm";
import { FeeBreakdown } from "@/components/ui/fee-breakdown";
import { OracleReputationBadge } from "./OracleReputationBadge";
import { ExternalLink, Share2, Star } from "lucide-react";
import { MARKET_CATEGORIES } from "@/lib/categories";
import { useFavoriteMarkets } from "@/hooks/useFavoriteMarkets";
import { PrivacyMode, getPrivacyBadge, formatTrader } from "@/lib/privacy";
import SealedTradeForm from "./SealedTradeForm";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4001";

interface BinaryMarketCardProps {
  market: Market;
  onRefresh?: () => void;
}

export function BinaryMarketCard({ market, onRefresh }: BinaryMarketCardProps) {
  const router = useRouter();
  const account = useCurrentAccount();
  const { mutate: signAndExecute } = useSignAndExecuteTransaction();
  const { showToast } = useToast();
  const { toggleFavorite, isFavorite } = useFavoriteMarkets();

  const [buyAmount, setBuyAmount] = useState("");
  const [buyingSide, setBuyingSide] = useState<boolean>(true); // true = YES
  const [isBuying, setIsBuying] = useState(false);
  const [sellAmount, setSellAmount] = useState("");
  const [sellingSide, setSellingSide] = useState<boolean>(true); // true = YES
  const [isSelling, setIsSelling] = useState(false);
  const [isRequestingResolution, setIsRequestingResolution] = useState(false);
  const [isRedeeming, setIsRedeeming] = useState(false);
  const [userWinningShares, setUserWinningShares] = useState<number | null>(
    null
  );
  const [userYesShares, setUserYesShares] = useState<number>(0);
  const [userNoShares, setUserNoShares] = useState<number>(0);
  const [isLoadingPosition, setIsLoadingPosition] = useState(false);
  const [isCheckingShares, setIsCheckingShares] = useState(false);
  const [sharesError, setSharesError] = useState<string | null>(null);
  const [sharesRefetchTrigger, setSharesRefetchTrigger] = useState(0);
  const [positionRefetchTrigger, setPositionRefetchTrigger] = useState(0);
  const [showEarlyResolution, setShowEarlyResolution] = useState(false);

  const isFavorited = isFavorite(market.id);

  const handleShare = async () => {
    const shareUrl = `${window.location.origin}/graph/${market.id}`;
    const shareText = `Check out this prediction market on Aletheia: "${
      market.statement
    }" - Currently at ${probabilityYes.toFixed(1)}% YES`;

    if (navigator.share) {
      try {
        await navigator.share({
          title: "Aletheia Market",
          text: shareText,
          url: shareUrl,
        });
        showToast("Shared successfully!", "success");
      } catch (error) {
        // User cancelled share
        console.log("Share cancelled");
      }
    } else {
      // Fallback: copy to clipboard
      try {
        await navigator.clipboard.writeText(`${shareText}\n${shareUrl}`);
        showToast("Link copied to clipboard!", "success");
      } catch (error) {
        showToast("Failed to copy link", "error");
      }
    }
  };

  const probabilityYes = market.probabilityYes / 100; // Convert to percentage
  const probabilityNo = (10000 - market.probabilityYes) / 100;

  const isClosed = Date.now() > market.closeTime;
  const canRequestResolution =
    isClosed && !market.isResolved && Date.now() >= market.resolveTime;

  // Fetch user positions for active markets (for selling)
  useEffect(() => {
    if (!account || market.isResolved) {
      setUserYesShares(0);
      setUserNoShares(0);
      return;
    }

    let cancelled = false;

    async function fetchUserPosition() {
      if (!account) return;

      setIsLoadingPosition(true);
      try {
        const response = await fetch(
          `${API_URL}/api/portfolio/${market.id}?address=${account.address}`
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

        if (cancelled) return;

        const yesPosition = positions.find((pos: any) => pos.position === "YES");
        const noPosition = positions.find((pos: any) => pos.position === "NO");

        // Shares are stored in MIST (raw blockchain values)
        setUserYesShares(yesPosition?.shares || 0);
        setUserNoShares(noPosition?.shares || 0);
      } catch (error) {
        console.error("Error fetching user position:", error);
        setUserYesShares(0);
        setUserNoShares(0);
      } finally {
        if (!cancelled) {
          setIsLoadingPosition(false);
        }
      }
    }

    fetchUserPosition();

    return () => {
      cancelled = true;
    };
  }, [account, market.id, market.isResolved, positionRefetchTrigger]);

  // Fetch user shares when market is resolved
  useEffect(() => {
    if (!account || !market.isResolved || market.outcome === undefined) {
      setUserWinningShares(null);
      setIsCheckingShares(false);
      setSharesError(null);
      return;
    }

    let cancelled = false;

    async function fetchUserShares() {
      if (!account) return;

      setIsCheckingShares(true);
      setSharesError(null);

      try {
        // Fetch user positions from the indexer API
        const response = await fetch(
          `${API_URL}/api/portfolio/${market.id}?address=${account.address}`
        );

        if (!response.ok) {
          // If 404, user has no positions (0 shares)
          if (response.status === 404) {
            setUserWinningShares(0);
            setSharesError(null);
            return;
          }
          throw new Error(`Failed to fetch shares: ${response.statusText}`);
        }

        const data = await response.json();
        const positions = data.positions || [];

        if (cancelled) return;

        // Find the position for the winning side
        const winningSide = market.outcome ? "YES" : "NO";
        const winningPosition = positions.find(
          (pos: any) => pos.position === winningSide
        );

        if (winningPosition && winningPosition.shares > 0) {
          // Convert shares from SUI to MIST (shares are stored in MIST in the contract)
          // The indexer stores shares in the same units as the contract (MIST)
          const sharesInMist = Math.floor(winningPosition.shares);
          setUserWinningShares(sharesInMist);
          setSharesError(null);
        } else {
          // No winning shares
          setUserWinningShares(0);
          setSharesError(null);
        }
      } catch (error: any) {
        if (cancelled) return;
        console.error("Error fetching user shares:", error);

        const errorMessage =
          error?.message || "Failed to fetch shares from indexer";
        setSharesError(errorMessage);
        // Set to 0 instead of null so it shows the "no shares" message
        setUserWinningShares(0);
      } finally {
        if (!cancelled) {
          setIsCheckingShares(false);
        }
      }
    }

    fetchUserShares();

    return () => {
      cancelled = true;
    };
  }, [
    account,
    market.id,
    market.isResolved,
    market.outcome,
    sharesRefetchTrigger,
  ]);

  const handleBuy = () => {
    if (!account || !buyAmount) {
      showToast("Please connect wallet and enter amount", "error");
      return;
    }

    const amount = parseFloat(buyAmount);
    if (amount <= 0) {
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

    // Calculate total cost including fee
    const { total } = calculateTotalCost(amount);
    const totalMist = Math.floor(total * 1_000_000_000);

    const tx = new Transaction();
    const [coin] = tx.splitCoins(tx.gas, [tx.pure.u64(totalMist)]);

    // Set gas budget to prevent automatic budget calculation issues
    tx.setGasBudget(20_000_000); // 0.02 SUI

    // Calculate approximate quantity (simplified)
    const quantity = Math.floor(amount * 1_000_000_000);

    // Log transaction details for debugging
    console.log('Buy transaction details:', {
      marketId: market.id,
      treasuryId,
      quantity,
      totalMist,
      buyingSide,
    });

    if (buyingSide) {
      tx.moveCall({
        target: `${PACKAGE_ID}::lmsr_market::buy_yes`,
        arguments: [
          tx.object(market.id),
          tx.object(treasuryId),
          tx.pure.u64(quantity),
          coin,
        ],
      });
    } else {
      tx.moveCall({
        target: `${PACKAGE_ID}::lmsr_market::buy_no`,
        arguments: [
          tx.object(market.id),
          tx.object(treasuryId),
          tx.pure.u64(quantity),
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

          // Trigger position refetch
          setPositionRefetchTrigger((prev) => prev + 1);

          // Poll for updated probability with retries
          // The event indexer polls every 5 seconds, so we need to wait and retry
          let retries = 0;
          const maxRetries = 6; // 6 * 1.5s = 9 seconds max wait
          const retryDelay = 1500; // 1.5 seconds between retries

          const pollForUpdate = async () => {
            try {
              // Fetch current probability for this market
              const probResponse = await fetch(
                `${API_URL}/api/markets/${market.id}/probability/current`
              );

              if (probResponse.ok) {
                const probData = await probResponse.json();
                const newProb = probData.probabilityYes;

                // Check if probability has changed (or if this is the first trade)
                const currentProb = market.probabilityYes || 5000;
                const hasChanged = Math.abs(newProb - currentProb) > 10; // 0.1% change threshold

                if (hasChanged || retries >= 2) {
                  // Probability updated or we've waited enough - refresh
                  onRefresh?.();
                  return; // Success, stop polling
                }
              }

              // If no change yet and we have retries left, try again
              if (retries < maxRetries) {
                retries++;
                setTimeout(pollForUpdate, retryDelay);
              } else {
                // Max retries reached, refresh anyway
                onRefresh?.();
              }
            } catch (error) {
              console.error("Error polling for probability update:", error);
              // On error, still try to refresh after a delay
              if (retries < maxRetries) {
                retries++;
                setTimeout(pollForUpdate, retryDelay);
              } else {
                onRefresh?.();
              }
            }
          };

          // Start polling after initial delay
          setTimeout(pollForUpdate, 2000);

          // Refetch positions after successful purchase
          setTimeout(() => {
            setPositionRefetchTrigger((prev) => prev + 1);
          }, 3000);
        },
        onError: (error) => {
          console.error("Error buying shares:", error);
          const errorMessage = extractTransactionError(error);
          showToast(errorMessage, "error");
        },
        onSettled: () => {
          setIsBuying(false);
        },
      }
    );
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

    // Convert amount to MIST
    const amountMist = Math.floor(amount * 1_000_000_000);

    // Check if user has enough shares
    const userShares = sellingSide ? userYesShares : userNoShares;
    if (userShares < amountMist) {
      showToast(
        `Insufficient ${sellingSide ? "YES" : "NO"} shares. You have ${formatSuiAmount(mistToSui(userShares))} shares.`,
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
          tx.object(market.id),
          tx.object(treasuryId),
          tx.pure.u64(amountMist),
        ],
      });
    } else {
      tx.moveCall({
        target: `${PACKAGE_ID}::lmsr_market::sell_no`,
        arguments: [
          tx.object(market.id),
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

          // Optimistic update - immediately subtract sold shares from UI
          // This gives instant feedback while we wait for the indexer to update
          if (sellingSide) {
            setUserYesShares((prev) => {
              const newValue = Math.max(0, prev - amountMist);
              return newValue;
            });
          } else {
            setUserNoShares((prev) => {
              const newValue = Math.max(0, prev - amountMist);
              return newValue;
            });
          }

          // Poll for updated positions with retries
          // The event indexer polls every 5 seconds, so we need to wait and retry
          let retries = 0;
          const maxRetries = 6; // 6 * 1.5s = 9 seconds max wait
          const retryDelay = 1500; // 1.5 seconds between retries

          const pollForPositionUpdate = async () => {
            try {
              if (!account) return;

              const response = await fetch(
                `${API_URL}/api/portfolio/${market.id}?address=${account.address}`
              );

              if (response.ok) {
                const data = await response.json();
                const positions = data.positions || [];

                const yesPosition = positions.find((pos: any) => pos.position === "YES");
                const noPosition = positions.find((pos: any) => pos.position === "NO");

                const newYesShares = yesPosition?.shares || 0;
                const newNoShares = noPosition?.shares || 0;

                // Always update with the latest values from the API
                // The optimistic update was just for immediate UI feedback
                setUserYesShares(newYesShares);
                setUserNoShares(newNoShares);
                
                // If we've gotten a response, consider it successful
                // The values might match our optimistic update, which is fine
                if (retries >= 1) {
                  // We've waited at least one retry cycle, refresh market data
                  onRefresh?.();
                  return; // Success, stop polling
                }
              }

              // If no change yet and we have retries left, try again
              if (retries < maxRetries) {
                retries++;
                setTimeout(pollForPositionUpdate, retryDelay);
              } else {
                // Max retries reached, refresh anyway
                setPositionRefetchTrigger((prev) => prev + 1);
                onRefresh?.();
              }
            } catch (error) {
              console.error("Error polling for position update:", error);
              // On error, still try to refresh after a delay
              if (retries < maxRetries) {
                retries++;
                setTimeout(pollForPositionUpdate, retryDelay);
              } else {
                setPositionRefetchTrigger((prev) => prev + 1);
                onRefresh?.();
              }
            }
          };

          // Start polling after initial delay
          setTimeout(pollForPositionUpdate, 2000);
        },
        onError: (error) => {
          console.error("Error selling shares:", error);
          const errorMessage = extractTransactionError(error);
          showToast(errorMessage, "error");
        },
        onSettled: () => {
          setIsSelling(false);
        },
      }
    );
  };

  const handleRequestResolution = () => {
    if (!account) {
      showToast("Please connect your wallet", "error");
      return;
    }

    setIsRequestingResolution(true);

    const tx = new Transaction();
    tx.moveCall({
      target: `${PACKAGE_ID}::lmsr_market::request_resolution`,
      arguments: [tx.object(market.id)],
    });

    signAndExecute(
      { transaction: tx },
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

  const handleRedeem = () => {
    if (!account) {
      showToast("Please connect your wallet", "error");
      return;
    }

    if (!market.isResolved || market.outcome === undefined) {
      showToast("Market is not resolved yet", "error");
      return;
    }

    if (userWinningShares === null || userWinningShares === 0) {
      showToast("You have no winning shares to redeem", "error");
      return;
    }

    setIsRedeeming(true);

    const tx = new Transaction();
    tx.moveCall({
      target: `${PACKAGE_ID}::lmsr_market::redeem`,
      arguments: [tx.object(market.id)],
    });

    signAndExecute(
      { transaction: tx },
      {
        onSuccess: () => {
          const sharesSui = (userWinningShares / 1_000_000_000).toFixed(4);
          showToast(`Successfully redeemed ${sharesSui} tokens!`, "success");
          setUserWinningShares(null);
          onRefresh?.();
        },
        onError: (error) => {
          console.error("Error redeeming shares:", error);
          const errorMessage = extractTransactionError(error);
          showToast(errorMessage, "error");
        },
        onSettled: () => {
          setIsRedeeming(false);
        },
      }
    );
  };

  function formatDate(timestamp: number): string {
    const date = new Date(timestamp);
    return (
      date.toLocaleDateString() +
      " " +
      date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    );
  }

  function formatTimeRemaining(timestamp: number): string {
    const now = Date.now();
    const diff = timestamp - now;
    if (diff <= 0) return "Closed";

    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));

    if (days > 0) return `${days}d ${hours}h`;
    if (hours > 0) return `${hours}h ${minutes}m`;
    return `${minutes}m`;
  }

  // Calculate liquidity indicator
  const totalShares = market.qYes + market.qNo;
  const liquidityLevel =
    totalShares > 100
      ? "High"
      : totalShares > 50
      ? "Medium"
      : totalShares > 10
      ? "Low"
      : "Very Low";
  const liquidityColor =
    liquidityLevel === "High"
      ? "text-green-500"
      : liquidityLevel === "Medium"
      ? "text-yellow-500"
      : liquidityLevel === "Low"
      ? "text-orange-500"
      : "text-red-500";

  // Get category info
  const categoryInfo = market.category
    ? MARKET_CATEGORIES.find((cat) => cat.id === market.category)
    : undefined;
  const CategoryIcon = categoryInfo?.icon;

  // Get privacy info
  const privacyMode = (market.privacyMode as PrivacyMode) || PrivacyMode.PUBLIC;
  const privacyBadge = getPrivacyBadge(privacyMode);
  const privacyConfig = {
    mode: privacyMode,
    sealEnabled: market.sealEnabled || false,
    nautilusEnabled: market.nautilusEnabled || false,
    revealOnResolution: true,
    anonymizeTraders: market.anonymizeTraders || false,
    encryptedFields: [],
  };

  // Check if this is a sealed market (requires SEAL encryption for trading)
  const isSealedMarket = 
    (privacyMode === PrivacyMode.PRIVATE || privacyMode === PrivacyMode.TEE_COMPUTE) &&
    market.sealEnabled;

  // Format creator display based on privacy settings
  const creatorDisplay = formatTrader(
    market.creator,
    privacyConfig,
    account?.address
  );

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
    router.push(`/graph/${market.id}`);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      whileHover={{ scale: 1.02, y: -4 }}
      className="cursor-pointer h-full"
    >
      <Card
        className="glassmorphic hover:border-primary/30 transition-all duration-300 overflow-visible relative group h-full flex flex-col !bg-background/60"
        onClick={handleCardClick}
      >
        <div className="absolute inset-0 bg-gradient-to-br from-primary/5 via-transparent to-accent/5 opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
        <CardHeader className="relative z-10">
          <div className="flex items-start justify-between mb-2 flex-wrap gap-2">
            <div className="flex gap-2 flex-wrap">
              <Badge variant="secondary">LMSR Market</Badge>
              {categoryInfo && CategoryIcon && (
                <Badge
                  variant="outline"
                  className={`text-xs ${categoryInfo.bgColor} ${categoryInfo.color}`}
                >
                  <CategoryIcon className="h-3 w-3 mr-1" />
                  {categoryInfo.label}
                </Badge>
              )}
              {privacyMode !== PrivacyMode.PUBLIC && (
                <Badge
                  variant="outline"
                  className={`text-xs ${privacyBadge.color}`}
                >
                  {privacyBadge.label}
                </Badge>
              )}
              <Badge variant="outline" className={`text-xs ${liquidityColor}`}>
                Liquidity: {liquidityLevel}
              </Badge>
            </div>
            <Badge variant="outline" className="text-xs">
              b={market.liquidityParam}
            </Badge>
          </div>
          <h3 className="text-base sm:text-lg font-semibold mb-2 break-words">{market.statement}</h3>
          <div className="text-xs text-muted-foreground flex flex-col xs:flex-row items-start xs:items-center justify-between gap-1">
            <span className="truncate max-w-full">Created by {creatorDisplay}</span>
            <span className="text-xs flex-shrink-0">{totalShares} total shares</span>
          </div>
        </CardHeader>
        <CardContent className="relative z-10 flex-1 flex flex-col">
          {market.isResolved ? (
            <div className="space-y-4">
              <div className="text-center py-4 px-6 bg-gray-800/50 border border-gray-700/50 rounded-lg">
                <p className="text-sm text-foreground mb-1">
                  Resolved by AI Oracle
                </p>
                <p className="text-2xl font-bold">
                  {market.outcome ? "YES" : "NO"}
                </p>
                <p className="text-xs text-muted-foreground mt-2">
                  Final probability: {probabilityYes.toFixed(1)}%
                </p>
              </div>

              {/* Oracle Reputation Badge */}
              <OracleReputationBadge
                address={process.env.NEXT_PUBLIC_ORACLE_ADDRESS || "0x..."}
                reputationScore={85}
                accuracy={87.5}
                totalResolutions={42}
                calibrationScore={92}
                averageResponseTime={8500}
                compact={true}
              />

              {userWinningShares !== null && userWinningShares > 0 && (
                <div className="bg-gray-800/50 border border-gray-700/50 rounded-lg p-4">
                  <div className="flex items-center justify-between mb-3">
                    <div>
                      <p className="text-sm text-foreground font-medium">
                        Your Winning Shares
                      </p>
                      <p className="text-2xl font-bold mt-1">
                        {(userWinningShares / 1_000_000_000).toFixed(4)} SUI
                      </p>
                    </div>
                  </div>
                  <Button
                    onClick={handleRedeem}
                    disabled={isRedeeming || !account}
                    className="w-full bg-gray-700 hover:bg-gray-600"
                  >
                    {isRedeeming ? (
                      <span className="flex items-center justify-center gap-2">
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
              )}

              {userWinningShares === 0 && !isCheckingShares && !sharesError && (
                <div className="bg-gray-600/20 border border-gray-600/50 rounded-lg p-4 text-center">
                  <p className="text-sm text-muted-foreground">
                    You don&apos;t have any winning shares in this market
                  </p>
                </div>
              )}

              {isCheckingShares && (
                <div className="bg-gray-600/20 border border-gray-600/50 rounded-lg p-4 text-center">
                  <div className="flex items-center justify-center gap-2">
                    <Spinner size="sm" />
                    <p className="text-sm text-muted-foreground">
                      Checking your shares...
                    </p>
                  </div>
                </div>
              )}

              {sharesError && !isCheckingShares && (
                <div className="bg-red-900/20 border border-red-700/50 rounded-lg p-4 text-center space-y-2">
                  <p className="text-sm text-red-400">
                    Error checking shares: {sharesError}
                  </p>
                  <Button
                    onClick={() => {
                      setSharesError(null);
                      setUserWinningShares(null);
                      setSharesRefetchTrigger((prev) => prev + 1);
                    }}
                    variant="outline"
                    size="sm"
                    className="mt-2"
                  >
                    Retry
                  </Button>
                </div>
              )}
            </div>
          ) : (
            <>
              <div className="mb-4">
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-2 gap-2">
                  <span className="text-xs sm:text-sm text-muted-foreground">
                    Current Probabilities
                  </span>
                  <div className="flex flex-wrap gap-1">
                    <Button
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleFavorite(market.id);
                      }}
                      variant="ghost"
                      size="sm"
                      className={`h-auto p-1.5 sm:p-1 text-xs ${
                        isFavorited
                          ? "text-yellow-500 hover:text-yellow-400"
                          : "hover:text-gray-300"
                      }`}
                      title={
                        isFavorited
                          ? "Remove from favorites"
                          : "Add to favorites"
                      }
                    >
                      <Star
                        className={`w-3 h-3 sm:mr-1 ${
                          isFavorited ? "fill-current" : ""
                        }`}
                      />
                      <span className="hidden sm:inline ml-1">{isFavorited ? "Saved" : "Save"}</span>
                    </Button>
                    <Button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleShare();
                      }}
                      variant="ghost"
                      size="sm"
                      className="h-auto p-1.5 sm:p-1 text-xs hover:text-gray-300"
                    >
                      <Share2 className="w-3 h-3 sm:mr-1" />
                      <span className="hidden sm:inline ml-1">Share</span>
                    </Button>
                    <Button
                      onClick={(e) => {
                        e.stopPropagation();
                        window.open(`/graph/${market.id}`, "_blank");
                      }}
                      variant="ghost"
                      size="sm"
                      className="h-auto p-1.5 sm:p-1 text-xs hover:text-gray-300"
                    >
                      <ExternalLink className="w-3 h-3 sm:mr-1" />
                      <span className="hidden sm:inline ml-1">View Graph</span>
                    </Button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 mb-3">
                  <Card className="text-center p-3 bg-gray-800/50 border-gray-700/50 rounded-lg">
                    <p className="text-xs text-foreground mb-1">YES</p>
                    <p className="text-2xl font-bold">
                      {probabilityYes.toFixed(1)}%
                    </p>
                    <p className="text-xs text-muted-foreground mt-1">
                      {market.qYes} shares
                    </p>
                    <Progress value={probabilityYes} className="mt-2 h-1" />
                  </Card>

                  <Card className="text-center p-3 bg-gray-800/50 border-gray-700/50 rounded-lg">
                    <p className="text-xs text-foreground mb-1">NO</p>
                    <p className="text-2xl font-bold">
                      {probabilityNo.toFixed(1)}%
                    </p>
                    <p className="text-xs text-muted-foreground mt-1">
                      {market.qNo} shares
                    </p>
                    <Progress value={probabilityNo} className="mt-2 h-1" />
                  </Card>
                </div>
              </div>

              {/* User Positions for Active Markets */}
              {account && !market.isResolved && (
                <div className="mb-4">
                  {isLoadingPosition ? (
                    <Card className="p-3 bg-gray-800/50 border-gray-700/50 rounded-lg">
                      <div className="flex items-center gap-2">
                        <Spinner size="sm" />
                        <p className="text-xs text-muted-foreground">
                          Loading your positions...
                        </p>
                      </div>
                    </Card>
                  ) : (userYesShares > 0 || userNoShares > 0) ? (
                    <Card className="p-3 bg-gray-800/50 border-gray-700/50 rounded-lg">
                      <p className="text-xs text-muted-foreground mb-2">
                        Your Positions
                      </p>
                      <div className="grid grid-cols-2 gap-3 text-sm">
                        {userYesShares > 0 && (
                          <div className="flex items-center justify-between p-2 bg-green-500/10 border border-green-500/30 rounded">
                            <span className="text-muted-foreground">YES:</span>
                            <span className="font-semibold text-green-400">
                              {formatSuiAmount(mistToSui(userYesShares))} SUI
                            </span>
                          </div>
                        )}
                        {userNoShares > 0 && (
                          <div className="flex items-center justify-between p-2 bg-red-500/10 border border-red-500/30 rounded">
                            <span className="text-muted-foreground">NO:</span>
                            <span className="font-semibold text-red-400">
                              {formatSuiAmount(mistToSui(userNoShares))} SUI
                            </span>
                          </div>
                        )}
                      </div>
                    </Card>
                  ) : null}
                </div>
              )}

              {!isClosed && !market.isResolved && (
                <div className="mb-4">
                  <Button
                    onClick={() => setShowEarlyResolution(!showEarlyResolution)}
                    variant="outline"
                    className="w-full"
                    size="sm"
                  >
                    {showEarlyResolution ? "▼" : "▶"} Submit Early Resolution
                    Evidence
                  </Button>

                  {showEarlyResolution && (
                    <div className="mt-3">
                      <EarlyResolutionForm
                        marketId={market.id}
                        marketStatement={market.statement}
                        oraclePublicKey={
                          process.env.NEXT_PUBLIC_ORACLE_ADDRESS || ""
                        }
                      />
                    </div>
                  )}
                </div>
              )}

              {!isClosed && (
                <div className="space-y-3">
                  {isSealedMarket ? (
                    // Use SealedTradeForm for sealed markets
                    <SealedTradeForm
                      marketId={market.id}
                      currentProbability={probabilityYes}
                      liquidityParam={market.liquidityParam}
                    />
                  ) : (
                    // Regular trading form for non-sealed markets
                    <>
                      {/* Buy Section */}
                      <div>
                        <p className="text-xs text-muted-foreground mb-2">Buy Shares</p>
                        <div className="flex gap-2 mb-2">
                          <Button
                            onClick={() => setBuyingSide(true)}
                            variant={buyingSide ? "default" : "secondary"}
                            className={`flex-1 min-h-12 text-base ${
                              buyingSide ? "bg-gray-700 hover:bg-gray-600" : ""
                            }`}
                          >
                            YES
                          </Button>
                          <Button
                            onClick={() => setBuyingSide(false)}
                            variant={!buyingSide ? "default" : "secondary"}
                            className={`flex-1 min-h-12 text-base ${
                              !buyingSide ? "bg-gray-700 hover:bg-gray-600" : ""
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

                      {/* Sell Section */}
                      {account && (userYesShares > 0 || userNoShares > 0) && (
                        <div>
                          <p className="text-xs text-muted-foreground mb-2">Sell Shares</p>
                          <div className="flex gap-2 mb-2">
                            <Button
                              onClick={() => setSellingSide(true)}
                              variant={sellingSide ? "default" : "secondary"}
                              disabled={userYesShares === 0}
                              className={`flex-1 min-h-12 text-base ${
                                sellingSide ? "bg-red-600 hover:bg-red-700" : ""
                              }`}
                            >
                              YES ({formatSuiAmount(mistToSui(userYesShares))})
                            </Button>
                            <Button
                              onClick={() => setSellingSide(false)}
                              variant={!sellingSide ? "default" : "secondary"}
                              disabled={userNoShares === 0}
                              className={`flex-1 min-h-12 text-base ${
                                !sellingSide ? "bg-red-600 hover:bg-red-700" : ""
                              }`}
                            >
                              NO ({formatSuiAmount(mistToSui(userNoShares))})
                            </Button>
                          </div>

                          <div className="flex gap-2">
                            <Input
                              type="number"
                              value={sellAmount}
                              onChange={(e) => setSellAmount(e.target.value)}
                              placeholder="Amount in SUI"
                              className="flex-1 min-h-12 text-base"
                              step="0.1"
                              min="0"
                              disabled={isSelling}
                            />
                            <Button
                              onClick={handleSell}
                              disabled={!account || !sellAmount || isSelling}
                              className="min-h-12 px-6 bg-red-600 hover:bg-red-700"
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
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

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
                <Card className="text-center py-3 px-4 bg-gray-800/50 border-gray-700/50">
                  <p className="text-sm text-foreground">
                    Market closed - Resolution available{" "}
                    {formatDate(market.resolveTime)}
                  </p>
                </Card>
              )}

              {!isClosed && (
                <div className="mt-3 text-xs text-muted-foreground text-center">
                  Closes: {formatTimeRemaining(market.closeTime)}
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </motion.div>
  );
}
