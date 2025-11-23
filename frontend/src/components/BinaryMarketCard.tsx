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
import { getTreasuryId, formatSuiAmount, mistToSui } from "@/lib/fees";
import { calculateSellRefund, formatShares } from "@/lib/lmsr";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Spinner } from "@/components/ui/spinner";
import { FeeBreakdown } from "@/components/ui/fee-breakdown";
import { OracleReputationBadge } from "./OracleReputationBadge";
import { ExternalLink } from "lucide-react";
import { PrivacyMode, getPrivacyBadge, formatTrader } from "@/lib/privacy";
import { formatTimeRemaining } from "@/lib/marketUtils";
import { CategoryBadge } from "./CategoryBadge";
import { LiquidityIndicator } from "./LiquidityIndicator";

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
  const [userYesValue, setUserYesValue] = useState<number>(0);
  const [userNoValue, setUserNoValue] = useState<number>(0);
  const [userYesPnL, setUserYesPnL] = useState<number>(0);
  const [userNoPnL, setUserNoPnL] = useState<number>(0);
  const [userYesCost, setUserYesCost] = useState<number>(0);
  const [userNoCost, setUserNoCost] = useState<number>(0);
  const [isLoadingPosition, setIsLoadingPosition] = useState(false);
  const [isCheckingShares, setIsCheckingShares] = useState(false);
  const [sharesError, setSharesError] = useState<string | null>(null);
  const [sharesRefetchTrigger, setSharesRefetchTrigger] = useState(0);
  const [positionRefetchTrigger, setPositionRefetchTrigger] = useState(0);
  const [oracleId, setOracleId] = useState<string | undefined>(undefined);

  const probabilityYes = market.probabilityYes / 100; // Convert to percentage
  const probabilityNo = (10000 - market.probabilityYes) / 100;

  const isClosed = Date.now() > market.closeTime;
  const canRequestResolution =
    isClosed && !market.isResolved && Date.now() >= market.resolveTime;

  // Fetch oracle ID from address
  useEffect(() => {
    const oracleAddress = process.env.NEXT_PUBLIC_ORACLE_ADDRESS;
    if (!oracleAddress) return;

    const fetchOracleId = async () => {
      try {
        const response = await fetch(`${API_URL}/api/oracles`);
        if (!response.ok) return;

        const data = await response.json();
        const oracle = data.oracles?.find(
          (o: any) => o.address === oracleAddress
        );
        if (oracle) {
          setOracleId(oracle.oracleId);
        }
      } catch (error) {
        console.error("Error fetching oracle ID:", error);
      }
    };

    fetchOracleId();
  }, []);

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

        const yesPosition = positions.find(
          (pos: any) => pos.position === "YES"
        );
        const noPosition = positions.find((pos: any) => pos.position === "NO");

        // Shares are already in SUI (converted by backend API)
        setUserYesShares(yesPosition?.shares || 0);
        setUserNoShares(noPosition?.shares || 0);
        setUserYesValue(yesPosition?.currentValue || 0);
        setUserNoValue(noPosition?.currentValue || 0);
        setUserYesPnL(yesPosition?.unrealizedPnL || 0);
        setUserNoPnL(noPosition?.unrealizedPnL || 0);
        setUserYesCost(yesPosition?.totalCost || 0);
        setUserNoCost(noPosition?.totalCost || 0);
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
          // The backend API returns shares in SUI (converted from MIST if > 1000)
          // Convert SUI back to MIST for display and redemption
          // If shares > 1_000_000_000, they're likely already in MIST (edge case), otherwise convert from SUI
          const sharesInMist =
            winningPosition.shares > 1_000_000_000
              ? Math.floor(winningPosition.shares) // Already in MIST
              : Math.floor(winningPosition.shares * 1_000_000_000); // Convert SUI to MIST
          console.log("[BinaryMarketCard] Winning shares:", {
            raw: winningPosition.shares,
            sharesInMist,
            sharesInSui: (sharesInMist / 1_000_000_000).toFixed(4),
            winningSide,
          });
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

  const handleSell = () => {
    if (!account || !sellAmount) {
      showToast("Please connect wallet and enter amount", "error");
      return;
    }

    const shares = parseFloat(sellAmount);
    if (shares <= 0) {
      showToast("Please enter a valid share amount", "error");
      return;
    }

    // Convert shares (in SUI) to MIST for contract call
    const sharesMist = Math.floor(shares * 1_000_000_000);

    // Check if user has enough shares (both in SUI)
    const userShares = sellingSide ? userYesShares : userNoShares;
    if (userShares < shares) {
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

    try {
      // Calculate expected refund using LMSR formula (no fee deducted)
      const outcomeToSell = sellingSide ? 0 : 1; // 0 = YES, 1 = NO
      const refundSui = calculateSellRefund(
        market.qYes || 0,
        market.qNo || 0,
        outcomeToSell,
        sharesMist,
        market.liquidityParam || 1_000_000
      );

      // Log transaction details for debugging
      console.log("Sell transaction details:", {
        marketId: market.id,
        treasuryId,
        shares: formatShares(sharesMist),
        sharesMist,
        refundSui: refundSui.toFixed(9),
        sellingSide,
      });

      const tx = new Transaction();
      tx.setGasBudget(200_000_000); // 0.2 SUI

      // Clock object ID is 0x6 (well-known shared object in Sui)
      const CLOCK_OBJECT_ID = "0x6";

      if (sellingSide) {
        tx.moveCall({
          target: `${PACKAGE_ID}::lmsr_market::sell_yes`,
          arguments: [
            tx.object(market.id),
            tx.object(treasuryId),
            tx.object(CLOCK_OBJECT_ID), // Clock object
            tx.pure.u64(sharesMist),
          ],
        });
      } else {
        tx.moveCall({
          target: `${PACKAGE_ID}::lmsr_market::sell_no`,
          arguments: [
            tx.object(market.id),
            tx.object(treasuryId),
            tx.object(CLOCK_OBJECT_ID), // Clock object
            tx.pure.u64(sharesMist),
          ],
        });
      }

      signAndExecute(
        { transaction: tx },
        {
          onSuccess: () => {
            showToast(`${sellingSide ? "YES" : "NO"} shares sold!`, "success");
            setSellAmount("");

            // Optimistic update - immediately subtract sold shares from UI
            // This gives instant feedback while we wait for the indexer to update
            if (sellingSide) {
              setUserYesShares((prev) => {
                const newValue = Math.max(0, prev - sharesMist);
                return newValue;
              });
            } else {
              setUserNoShares((prev) => {
                const newValue = Math.max(0, prev - sharesMist);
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

                  const yesPosition = positions.find(
                    (pos: any) => pos.position === "YES"
                  );
                  const noPosition = positions.find(
                    (pos: any) => pos.position === "NO"
                  );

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
    } catch (error) {
      console.error("Error in handleSell:", error);
      const errorMessage =
        error instanceof Error ? error.message : "Unknown error";
      showToast(`Failed to prepare transaction: ${errorMessage}`, "error");
      setIsSelling(false);
    }
  };

  const handleRequestResolution = () => {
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
        tx.object(market.id),
        tx.object(CLOCK_OBJECT_ID), // Clock object
      ],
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
      ? "text-chart-2"
      : totalShares >= 1000
      ? "text-highlight"
      : totalShares >= 100
      ? "text-chart-4"
      : "text-destructive";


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
        className="glassmorphic hover:border-foreground/30 transition-all duration-300 overflow-visible relative group h-full flex flex-col !bg-background/60"
        onClick={handleCardClick}
      >
        <div className="absolute inset-0 bg-gradient-to-br from-primary/5 via-transparent to-accent/5 opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
        <CardHeader className="relative z-10">
          <div className="flex items-start justify-between mb-2 flex-wrap gap-2">
            <div className="flex gap-2 flex-wrap">
              <CategoryBadge categoryId={market.category} />
              {privacyMode !== PrivacyMode.PUBLIC && (
                <Badge
                  variant="outline"
                  className={`text-xs ${privacyBadge.color}`}
                >
                  {privacyBadge.label}
                </Badge>
              )}
            </div>
          </div>
          <h3 className="text-base sm:text-lg font-semibold mb-2 break-words">
            {market.statement}
          </h3>
          <div className="text-xs text-muted-foreground flex flex-col xs:flex-row items-start xs:items-center justify-between gap-1">
            <span className="truncate max-w-full">
              Created by {creatorDisplay}
            </span>
            <span className="text-xs flex-shrink-0">
              {totalShares} total shares
            </span>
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
                oracleId={oracleId}
                showOnChain={!!oracleId}
                compact={true}
              />

              {/* REDEEM UI COMMENTED OUT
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
                <div className="bg-destructive/20 border border-foreground/50 rounded-lg p-4 text-center space-y-2">
                  <p className="text-sm text-destructive">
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
              */}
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
                  ) : userYesShares > 0 || userNoShares > 0 ? (
                    <Card className="p-3 bg-gray-800/50 border-gray-700/50 rounded-lg">
                      <p className="text-xs text-muted-foreground mb-2">
                        Your Positions
                      </p>
                      <div className="grid grid-cols-2 gap-3 text-sm">
                        {userYesShares > 0 && (
                          <div className="p-2 bg-chart-2/10 border border-foreground/30 rounded">
                            <div className="flex items-center justify-between mb-1">
                              <span className="text-muted-foreground">
                                YES:
                              </span>
                              <span className="font-semibold text-chart-2">
                                {formatSuiAmount(userYesValue)} SUI
                              </span>
                            </div>
                            <div className="flex justify-between text-xs">
                              <span className="text-muted-foreground">
                                {formatSuiAmount(userYesShares)} shares
                              </span>
                              <span className={userYesPnL >= 0 ? "text-green-500" : "text-red-500"}>
                                {userYesPnL >= 0 ? "+" : ""}{formatSuiAmount(userYesPnL)}
                              </span>
                            </div>
                          </div>
                        )}
                        {userNoShares > 0 && (
                          <div className="p-2 bg-destructive/10 border border-foreground/30 rounded">
                            <div className="flex items-center justify-between mb-1">
                              <span className="text-muted-foreground">NO:</span>
                              <span className="font-semibold text-destructive">
                                {formatSuiAmount(userNoValue)} SUI
                              </span>
                            </div>
                            <div className="flex justify-between text-xs">
                              <span className="text-muted-foreground">
                                {formatSuiAmount(userNoShares)} shares
                              </span>
                              <span className={userNoPnL >= 0 ? "text-green-500" : "text-red-500"}>
                                {userNoPnL >= 0 ? "+" : ""}{formatSuiAmount(userNoPnL)}
                              </span>
                            </div>
                          </div>
                        )}
                      </div>
                    </Card>
                  ) : null}
                </div>
              )}

              {!isClosed && (
                <div className="space-y-3">
                  {/* Regular trading form */}
                  <>
                    {/* Sell Section */}
                    {account && (userYesShares > 0 || userNoShares > 0) && (
                      <div>
                        <p className="text-xs text-muted-foreground mb-2">
                          Sell Shares
                        </p>
                        <div className="flex gap-2 mb-2">
                          <Button
                            onClick={() => setSellingSide(true)}
                            variant={sellingSide ? "default" : "secondary"}
                            disabled={userYesShares === 0}
                            className={`flex-1 min-h-12 text-base ${
                              sellingSide ? "bg-destructive hover:bg-destructive/90" : ""
                            }`}
                          >
                            YES ({formatSuiAmount(userYesShares)})
                          </Button>
                          <Button
                            onClick={() => setSellingSide(false)}
                            variant={!sellingSide ? "default" : "secondary"}
                            disabled={userNoShares === 0}
                            className={`flex-1 min-h-12 text-base ${
                              !sellingSide ? "bg-destructive hover:bg-destructive/90" : ""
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
                            placeholder="Shares to sell (amount)"
                            className="flex-1 min-h-12 text-base"
                            step="0.000001"
                            min="0"
                            disabled={isSelling}
                          />
                          <Button
                            onClick={handleSell}
                            disabled={!account || !sellAmount || isSelling}
                            className="min-h-12 px-6 bg-destructive hover:bg-destructive/90"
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
