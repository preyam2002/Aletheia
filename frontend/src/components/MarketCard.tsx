"use client";

import { useState, useEffect } from "react";
import {
  useSignAndExecuteTransaction,
  useCurrentAccount,
  useSuiClient,
} from "@mysten/dapp-kit";
import { Transaction } from "@mysten/sui/transactions";
import { PACKAGE_ID } from "@/lib/suiClient";
import { Market } from "@/hooks/useMarkets";
import { useToast } from "@/hooks/useToast";
import { useTreasury } from "@/hooks/useTreasury";
import { extractTransactionError } from "@/lib/utils";
import { useTransactionError } from "@/contexts/TransactionErrorContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Spinner } from "@/components/ui/spinner";

interface MarketCardProps {
  market: Market;
}

interface UserTokenBalance {
  yesCoins: Array<{ objectId: string; balance: string }>;
  noCoins: Array<{ objectId: string; balance: string }>;
}

export function MarketCard({ market }: MarketCardProps) {
  const account = useCurrentAccount();
  const suiClient = useSuiClient();
  const { mutate: signAndExecute } = useSignAndExecuteTransaction();
  const { showToast } = useToast();
  const { showError: showTransactionError } = useTransactionError();
  const { treasuryId } = useTreasury();

  const [stakeAmount, setStakeAmount] = useState("");
  const [stakeSide, setStakeSide] = useState<boolean>(true); // true = YES, false = NO
  const [userTokens, setUserTokens] = useState<UserTokenBalance>({
    yesCoins: [],
    noCoins: [],
  });
  const [loadingTokens, setLoadingTokens] = useState(false);
  const [isBuying, setIsBuying] = useState(false);
  const [isSelling, setIsSelling] = useState(false);
  const [isRedeeming, setIsRedeeming] = useState(false);
  const [isRequestingResolution, setIsRequestingResolution] = useState(false);

  // Calculate probabilities from LMSR market data
  const yesOdds = market.probabilityYes / 100; // probabilityYes is in basis points (0-10000)
  const noOdds = 100 - yesOdds;

  const isClosed = Date.now() > market.closeTime;
  const canRequestResolution =
    isClosed && !market.isResolved && Date.now() >= market.resolveTime;

  // Load user's token balances
  useEffect(() => {
    if (!account) {
      setUserTokens({ yesCoins: [], noCoins: [] });
      return;
    }

    loadUserTokens();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [account?.address, market.id]);

  async function loadUserTokens() {
    if (!account) return;

    try {
      setLoadingTokens(true);
      const yesCoinType = `${PACKAGE_ID}::market_tokens::YES`;
      const noCoinType = `${PACKAGE_ID}::market_tokens::NO`;

      const [yesCoins, noCoins] = await Promise.all([
        suiClient.getCoins({
          owner: account.address,
          coinType: yesCoinType,
        }),
        suiClient.getCoins({
          owner: account.address,
          coinType: noCoinType,
        }),
      ]);

      setUserTokens({
        yesCoins: yesCoins.data.map((c) => ({
          objectId: c.coinObjectId,
          balance: c.balance || "0",
        })),
        noCoins: noCoins.data.map((c) => ({
          objectId: c.coinObjectId,
          balance: c.balance || "0",
        })),
      });
    } catch (err: unknown) {
      console.error("Error loading user tokens:", err);
    } finally {
      setLoadingTokens(false);
    }
  }

  const totalYesBalance = userTokens.yesCoins.reduce(
    (sum, c) => sum + BigInt(c.balance),
    BigInt(0)
  );
  const totalNoBalance = userTokens.noCoins.reduce(
    (sum, c) => sum + BigInt(c.balance),
    BigInt(0)
  );
  const yesBalanceSui = Number(totalYesBalance) / 1_000_000_000;
  const noBalanceSui = Number(totalNoBalance) / 1_000_000_000;

  // Calculate total pool size (use pool fields if available, otherwise use qYes + qNo)
  const totalPool =
    (market.yesPool ?? market.qYes ?? 0) + (market.noPool ?? market.qNo ?? 0);

  const handleBuy = () => {
    if (!account || !stakeAmount) {
      showToast("Please connect wallet and enter stake amount", "error");
      return;
    }

    const amount = parseFloat(stakeAmount);
    if (amount <= 0) {
      showToast("Please enter a valid amount", "error");
      return;
    }

    // Check if pool IDs are available
    if (!market.yesPoolId || !market.noPoolId) {
      showToast("Market pools not initialized", "error");
      return;
    }

    setIsBuying(true);

    const tx = new Transaction();
    const [coin] = tx.splitCoins(tx.gas, [tx.pure.u64(amount * 1_000_000_000)]);

    // Set gas budget to prevent automatic budget calculation issues
    tx.setGasBudget(200_000_000); // 0.2 SUI

    if (stakeSide) {
      // Buy YES tokens
      tx.moveCall({
        target: `${PACKAGE_ID}::market::buy_yes`,
        arguments: [
          tx.object(market.id),
          tx.object(market.yesPoolId),
          coin,
          tx.pure.u64(0), // min_yes_out (slippage protection - 0 for now)
        ],
      });
    } else {
      // Buy NO tokens
      tx.moveCall({
        target: `${PACKAGE_ID}::market::buy_no`,
        arguments: [
          tx.object(market.id),
          tx.object(market.noPoolId),
          coin,
          tx.pure.u64(0), // min_no_out
        ],
      });
    }

    signAndExecute(
      {
        transaction: tx,
      },
      {
        onSuccess: () => {
          showToast(
            `${stakeSide ? "YES" : "NO"} tokens purchased successfully!`,
            "success"
          );
          setStakeAmount("");
          loadUserTokens();
        },
        onError: (error: Error) => {
          console.error("Error buying tokens:", error);
          showTransactionError(error, "Transaction Failed - Buy Tokens");
        },
        onSettled: () => {
          setIsBuying(false);
        },
      }
    );
  };

  const handleSell = (side: boolean) => {
    if (!account) {
      showToast("Please connect your wallet", "error");
      return;
    }

    const coins = side ? userTokens.yesCoins : userTokens.noCoins;
    if (coins.length === 0) {
      showToast(
        `You don't have any ${side ? "YES" : "NO"} tokens to sell`,
        "error"
      );
      return;
    }

    // Check if pool IDs are available
    if (!market.yesPoolId || !market.noPoolId) {
      showToast("Market pools not initialized", "error");
      return;
    }

    setIsSelling(true);

    const tx = new Transaction();

    // Merge all coins of this type into one
    const coinObjects = coins.map((c) => tx.object(c.objectId));
    if (coinObjects.length === 0) {
      showToast(`No coins to merge`, "error");
      setIsSelling(false);
      return;
    }

    // Use first coin as primary, merge rest into it
    const primaryCoin = coinObjects[0];
    if (coinObjects.length > 1) {
      tx.mergeCoins(primaryCoin, coinObjects.slice(1));
    }

    if (side) {
      // Sell YES tokens
      tx.moveCall({
        target: `${PACKAGE_ID}::market::sell_yes`,
        arguments: [
          tx.object(market.id),
          tx.object(market.yesPoolId),
          primaryCoin,
          tx.pure.u64(0), // min_sui_out
        ],
      });
    } else {
      // Sell NO tokens
      tx.moveCall({
        target: `${PACKAGE_ID}::market::sell_no`,
        arguments: [
          tx.object(market.id),
          tx.object(market.noPoolId),
          primaryCoin,
          tx.pure.u64(0), // min_sui_out
        ],
      });
    }

    signAndExecute(
      {
        transaction: tx,
      },
      {
        onSuccess: () => {
          showToast(
            `${side ? "YES" : "NO"} tokens sold successfully!`,
            "success"
          );
          loadUserTokens();
        },
        onError: (error: Error) => {
          console.error("Error selling tokens:", error);
          showTransactionError(error, "Transaction Failed - Sell Tokens");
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
      target: `${PACKAGE_ID}::market::request_resolution`,
      arguments: [tx.object(market.id)],
    });

    signAndExecute(
      {
        transaction: tx,
      },
      {
        onSuccess: () => {
          showToast(
            "Resolution requested! Oracle will process shortly.",
            "success"
          );
        },
        onError: (error: Error) => {
          console.error("Error requesting resolution:", error);
          showTransactionError(
            error,
            "Transaction Failed - Request Resolution"
          );
        },
        onSettled: () => {
          setIsRequestingResolution(false);
        },
      }
    );
  };

  const handleRedeem = (side: boolean) => {
    if (!account || !treasuryId) {
      showToast(
        "Treasury not found. Please set NEXT_PUBLIC_TREASURY_ID in .env",
        "error"
      );
      return;
    }

    const coins = side ? userTokens.yesCoins : userTokens.noCoins;
    if (coins.length === 0) {
      showToast(
        `You don't have any ${side ? "YES" : "NO"} tokens to redeem`,
        "error"
      );
      return;
    }

    if (market.outcome !== side) {
      showToast(
        `You can only redeem ${
          market.outcome ? "YES" : "NO"
        } tokens (market resolved as ${market.outcome ? "YES" : "NO"})`,
        "error"
      );
      return;
    }

    // Check if pool IDs are available
    if (!market.yesPoolId || !market.noPoolId) {
      showToast("Market pools not initialized", "error");
      return;
    }

    setIsRedeeming(true);

    const tx = new Transaction();

    // Merge all coins of this type
    const coinObjects = coins.map((c) => tx.object(c.objectId));
    if (coinObjects.length === 0) {
      showToast(`No coins to redeem`, "error");
      setIsRedeeming(false);
      return;
    }

    // Use first coin as primary, merge rest into it
    const primaryCoin = coinObjects[0];
    if (coinObjects.length > 1) {
      tx.mergeCoins(primaryCoin, coinObjects.slice(1));
    }

    if (side) {
      // Redeem YES tokens
      tx.moveCall({
        target: `${PACKAGE_ID}::market::redeem_yes`,
        arguments: [
          tx.object(market.id),
          tx.object(market.yesPoolId),
          tx.object(treasuryId),
          primaryCoin,
        ],
      });
    } else {
      // Redeem NO tokens
      tx.moveCall({
        target: `${PACKAGE_ID}::market::redeem_no`,
        arguments: [
          tx.object(market.id),
          tx.object(market.noPoolId),
          tx.object(treasuryId),
          primaryCoin,
        ],
      });
    }

    signAndExecute(
      {
        transaction: tx,
      },
      {
        onSuccess: () => {
          showToast(
            `${side ? "YES" : "NO"} tokens redeemed successfully!`,
            "success"
          );
          loadUserTokens();
        },
        onError: (error: Error) => {
          console.error("Error redeeming tokens:", error);
          showTransactionError(error, "Transaction Failed - Redeem Tokens");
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

  return (
    <Card className="hover:border-border/50 transition-colors">
      <CardHeader>
        <div className="flex items-start justify-between mb-2">
          <Badge variant="secondary">{market.category}</Badge>
        </div>
        <h3 className="text-lg font-semibold mb-2">{market.statement}</h3>
        <div className="text-xs text-muted-foreground">
          Created by {market.creator.slice(0, 6)}...{market.creator.slice(-4)}
        </div>
      </CardHeader>
      <CardContent>
        {market.isResolved ? (
          <div className="mb-4">
            <div className="text-center py-4 px-6 bg-green-600/20 border border-green-600/50 rounded-lg">
              <p className="text-sm text-foreground mb-1">Resolved</p>
              <p className="text-2xl font-bold">
                {market.outcome ? "YES" : "NO"}
              </p>
            </div>

            {/* REDEEM UI COMMENTED OUT
            {(yesBalanceSui > 0 || noBalanceSui > 0) && (
              <div className="mt-4 space-y-2">
                {market.outcome === true && yesBalanceSui > 0 && (
                  <Button
                    onClick={() => handleRedeem(true)}
                    disabled={isRedeeming}
                    className="w-full"
                    variant="default"
                  >
                    {isRedeeming ? (
                      <span className="flex items-center justify-center gap-2">
                        <Spinner size="sm" />
                        Redeeming...
                      </span>
                    ) : (
                      `Redeem YES (${yesBalanceSui.toFixed(4)} tokens)`
                    )}
                  </Button>
                )}
                {market.outcome === false && noBalanceSui > 0 && (
                  <Button
                    onClick={() => handleRedeem(false)}
                    disabled={isRedeeming}
                    className="w-full"
                    variant="default"
                  >
                    {isRedeeming ? (
                      <span className="flex items-center justify-center gap-2">
                        <Spinner size="sm" />
                        Redeeming...
                      </span>
                    ) : (
                      `Redeem NO (${noBalanceSui.toFixed(4)} tokens)`
                    )}
                  </Button>
                )}
              </div>
            )}
            */}
          </div>
        ) : (
          <>
            <div className="mb-4">
              <div className="flex justify-between items-center mb-2">
                <span className="text-sm text-muted-foreground">
                  Market Odds
                </span>
                <span className="text-xs text-muted-foreground">
                  Pool: {(totalPool / 1_000_000_000).toFixed(2)} tokens
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <Card className="text-center p-3 bg-green-600/20 border-green-600/50">
                  <p className="text-xs text-foreground mb-1">YES</p>
                  <p className="text-2xl font-bold">{yesOdds.toFixed(1)}%</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    {((market.yesPool ?? 0) / 1_000_000_000).toFixed(2)} tokens
                  </p>
                  <Progress value={yesOdds} className="mt-2 h-1" />
                </Card>

                <Card className="text-center p-3 bg-red-600/20 border-red-600/50">
                  <p className="text-xs text-foreground mb-1">NO</p>
                  <p className="text-2xl font-bold">{noOdds.toFixed(1)}%</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    {((market.noPool ?? 0) / 1_000_000_000).toFixed(2)} tokens
                  </p>
                  <Progress value={noOdds} className="mt-2 h-1" />
                </Card>
              </div>
            </div>

            {/* User positions */}
            {loadingTokens ? (
              <Card className="mb-4 p-3 bg-muted/50">
                <div className="flex items-center gap-2">
                  <Spinner size="sm" />
                  <p className="text-xs text-muted-foreground">
                    Loading your positions...
                  </p>
                </div>
              </Card>
            ) : (
              (yesBalanceSui > 0 || noBalanceSui > 0) && (
                <Card className="mb-4 p-3 bg-muted/50">
                  <p className="text-xs text-muted-foreground mb-2">
                    Your Positions
                  </p>
                  <div className="flex gap-4 text-sm">
                    {yesBalanceSui > 0 && (
                      <div className="flex-1">
                        <span className="text-muted-foreground">YES:</span>
                        <span className="ml-2 font-semibold">
                          {yesBalanceSui.toFixed(4)}
                        </span>
                        {!isClosed && (
                          <Button
                            onClick={() => handleSell(true)}
                            disabled={isSelling}
                            variant="ghost"
                            size="sm"
                            className="ml-2 h-auto p-0 text-xs text-destructive hover:text-destructive"
                          >
                            {isSelling ? (
                              <span className="flex items-center gap-1">
                                <Spinner size="sm" />
                                Selling...
                              </span>
                            ) : (
                              "Sell"
                            )}
                          </Button>
                        )}
                      </div>
                    )}
                    {noBalanceSui > 0 && (
                      <div className="flex-1">
                        <span className="text-muted-foreground">NO:</span>
                        <span className="ml-2 font-semibold">
                          {noBalanceSui.toFixed(4)}
                        </span>
                        {!isClosed && (
                          <Button
                            onClick={() => handleSell(false)}
                            disabled={isSelling}
                            variant="ghost"
                            size="sm"
                            className="ml-2 h-auto p-0 text-xs text-destructive hover:text-destructive"
                          >
                            {isSelling ? (
                              <span className="flex items-center gap-1">
                                <Spinner size="sm" />
                                Selling...
                              </span>
                            ) : (
                              "Sell"
                            )}
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                </Card>
              )
            )}

            {!isClosed && (
              <div className="space-y-3">
                <div className="flex gap-2">
                  <Button
                    onClick={() => setStakeSide(true)}
                    variant={stakeSide ? "default" : "secondary"}
                    className={`flex-1 ${
                      stakeSide ? "bg-green-600 hover:bg-green-700" : ""
                    }`}
                  >
                    YES
                  </Button>
                  <Button
                    onClick={() => setStakeSide(false)}
                    variant={!stakeSide ? "default" : "secondary"}
                    className={`flex-1 ${
                      !stakeSide ? "bg-red-600 hover:bg-red-700" : ""
                    }`}
                  >
                    NO
                  </Button>
                </div>

                <div className="flex gap-2">
                  <Input
                    type="number"
                    value={stakeAmount}
                    onChange={(e) => setStakeAmount(e.target.value)}
                    placeholder="Amount"
                    className="flex-1"
                    step="0.1"
                    min="0"
                    disabled={isBuying}
                  />
                  <Button
                    onClick={handleBuy}
                    disabled={!account || !stakeAmount || isBuying}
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
              <Card className="text-center py-3 px-4 bg-yellow-600/20 border-yellow-600/50">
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
  );
}
