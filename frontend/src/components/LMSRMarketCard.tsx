"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  useSignAndExecuteTransaction,
  useCurrentAccount,
} from "@mysten/dapp-kit";
import { Transaction } from "@mysten/sui/transactions";
import { PACKAGE_ID, suiClient } from "@/lib/suiClient";
import { LMSRMarket } from "@/hooks/useLMSRMarkets";
import { useToast } from "@/hooks/useToast";
import { extractTransactionError } from "@/lib/utils";
import { getTreasuryId, formatSuiAmount } from "@/lib/fees";
import { formatShares } from "@/lib/lmsr";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Spinner } from "@/components/ui/spinner";
import { FeeBreakdown } from "@/components/ui/fee-breakdown";
import { OracleReputationBadge } from "./OracleReputationBadge";
import { ExternalLink } from "lucide-react";
import { MARKET_CATEGORIES } from "@/lib/categories";
import { PrivacyMode, getPrivacyBadge, formatTrader } from "@/lib/privacy";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4001";

interface LMSRMarketCardProps {
  market: LMSRMarket;
  onRefresh?: () => void;
}

export function LMSRMarketCard({ market, onRefresh }: LMSRMarketCardProps) {
  const router = useRouter();
  const account = useCurrentAccount();
  const { mutate: signAndExecute } = useSignAndExecuteTransaction();
  const { showToast } = useToast();

  const [buyAmount, setBuyAmount] = useState("");
  const [buyingSide, setBuyingSide] = useState<boolean>(true); // true = YES
  const [isBuying, setIsBuying] = useState(false);
  const [isRequestingResolution, setIsRequestingResolution] = useState(false);
  const [isRedeeming, setIsRedeeming] = useState(false);
  const [userWinningShares, setUserWinningShares] = useState<number | null>(
    null
  );
  const [isCheckingShares, setIsCheckingShares] = useState(false);
  const [sharesError, setSharesError] = useState<string | null>(null);
  const [sharesRefetchTrigger, setSharesRefetchTrigger] = useState(0);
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

  // Helper function to check on-chain shares (source of truth)
  const checkOnChainShares = async (
    marketId: string,
    address: string,
    outcome: boolean
  ): Promise<number> => {
    try {
      const functionName = outcome
        ? "get_user_yes_shares"
        : "get_user_no_shares";
      const tx = new Transaction();
      tx.moveCall({
        target: `${PACKAGE_ID}::lmsr_market::${functionName}`,
        arguments: [tx.object(marketId), tx.pure.address(address)],
      });

      const result = await suiClient.devInspectTransactionBlock({
        sender: address,
        transactionBlock: await tx.build({ client: suiClient }),
      });

      if (result.results?.[0]?.returnValues?.[0]) {
        const [bytes] = result.results[0].returnValues[0];
        // Decode u64 from base64 bytes (little-endian)
        const base64String =
          typeof bytes === "string"
            ? bytes
            : Buffer.from(bytes).toString("base64");
        const binaryString = atob(base64String);
        const uint8Array = new Uint8Array(binaryString.length);
        for (let i = 0; i < binaryString.length; i++) {
          uint8Array[i] = binaryString.charCodeAt(i);
        }
        // Read as little-endian u64 (8 bytes)
        let shares = BigInt(0);
        for (let i = 0; i < Math.min(8, uint8Array.length); i++) {
          shares += BigInt(uint8Array[i]) << (BigInt(i) * BigInt(8));
        }
        return Number(shares);
      }
    } catch (error) {
      console.error("Error checking on-chain shares:", error);
      // Return 0 if check fails (assume no shares)
    }
    return 0;
  };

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

          // Verify on-chain shares (source of truth) - if already redeemed, on-chain will be 0
          // market.outcome is guaranteed to be defined here due to the useEffect condition
          const onChainShares = await checkOnChainShares(
            market.id,
            account.address,
            market.outcome as boolean
          );

          if (cancelled) return;

          // Only set shares if on-chain verification confirms they exist
          // If on-chain is 0, shares have been redeemed
          if (onChainShares > 0) {
            console.log("[LMSRMarketCard] Winning shares:", {
              raw: winningPosition.shares,
              sharesInMist,
              onChainShares,
              sharesInSui: (sharesInMist / 1_000_000_000).toFixed(4),
              winningSide,
            });
            setUserWinningShares(onChainShares);
            setSharesError(null);
          } else {
            // On-chain shows 0, meaning already redeemed
            console.log(
              "[LMSRMarketCard] Shares already redeemed (on-chain: 0)"
            );
            setUserWinningShares(0);
            setSharesError(null);
          }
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
      const [coin] = tx.splitCoins(tx.gas, [tx.pure.u64(totalWithFee)]);

      // Set gas budget to prevent automatic budget calculation issues
      tx.setGasBudget(200_000_000); // 0.2 SUI

      // Log transaction details for debugging
      console.log("Buy transaction details:", {
        marketId: market.id,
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
            tx.object(market.id),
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
            tx.object(market.id),
            tx.object(treasuryId),
            tx.object(CLOCK_OBJECT_ID), // Clock object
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
    } catch (error) {
      console.error("Error in handleBuy:", error);
      const errorMessage =
        error instanceof Error ? error.message : "Unknown error";
      showToast(`Failed to prepare transaction: ${errorMessage}`, "error");
      setIsBuying(false);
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
        className="glassmorphic hover:border-primary/30 transition-all duration-300 overflow-hidden relative group h-full flex flex-col"
        onClick={handleCardClick}
      >
        <div className="absolute inset-0 bg-gradient-to-br from-primary/5 via-transparent to-accent/5 opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
        <CardHeader className="relative z-10">
          <div className="flex items-start justify-between mb-2 flex-wrap gap-2">
            <div className="flex gap-2 flex-wrap">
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
            </div>
          </div>
          <h3 className="text-lg font-semibold mb-2">{market.statement}</h3>
          <div className="text-xs text-muted-foreground flex items-center justify-between">
            <span>Created by {creatorDisplay}</span>
            <span className="text-xs">{totalShares} total shares</span>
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
                <div className="bg-gray-600/20 border border-gray-600/50 rounded-lg p-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm text-foreground font-medium">
                        Amount Won
                      </p>
                      <p className="text-2xl font-bold mt-1">0.0000 SUI</p>
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground mt-2 text-center">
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
              */}
            </div>
          ) : (
            <>
              <div className="mb-4">
                <div className="flex justify-between items-center mb-2">
                  <span className="text-sm text-muted-foreground">
                    Current Probabilities
                  </span>
                  <div className="flex gap-1">
                    <Button
                      onClick={(e) => {
                        e.stopPropagation();
                        window.open(`/graph/${market.id}`, "_blank");
                      }}
                      variant="ghost"
                      size="sm"
                      className="h-auto p-1 text-xs hover:text-gray-300"
                    >
                      <ExternalLink className="w-3 h-3 mr-1" />
                      View Graph
                    </Button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 mb-3">
                  <Card className="text-center p-3 bg-gray-800/50 border-gray-700/50">
                    <p className="text-xs text-foreground mb-1">YES</p>
                    <p className="text-2xl font-bold">
                      {probabilityYes.toFixed(1)}%
                    </p>
                    <p className="text-xs text-muted-foreground mt-1">
                      {market.qYes} shares
                    </p>
                    <Progress value={probabilityYes} className="mt-2 h-1" />
                  </Card>

                  <Card className="text-center p-3 bg-gray-800/50 border-gray-700/50">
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

              {!isClosed && (
                <div className="space-y-3">
                  <div className="flex gap-2">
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
                      placeholder="Amount to spend (SUI)"
                      className="flex-1 min-h-12 text-base"
                      step="0.0001"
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
              )}

              {/* Propose Resolution card commented out for now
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
              */}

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
