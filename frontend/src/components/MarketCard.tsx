// @ts-nocheck
"use client";

import { useState, useEffect } from "react";
import {
  useSignAndExecuteTransaction,
  useCurrentAccount,
  useSuiClient,
} from "@mysten/dapp-kit";
import { Transaction } from "@mysten/sui/transactions";
import { PACKAGE_ID } from "@/lib/suiClient";
import { LMSRMarket as Market } from "@/hooks/useLMSRMarkets";
import { useToast } from "@/hooks/useToast";
import { useTreasury } from "@/hooks/useTreasury";
import { extractTransactionError } from "@/lib/utils";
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
    } catch (err) {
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

    setIsBuying(true);

    const tx = new Transaction();
    const [coin] = tx.splitCoins(tx.gas, [tx.pure.u64(amount * 1_000_000_000)]);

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
        onError: (error) => {
          console.error("Error buying tokens:", error);
          const errorMessage = extractTransactionError(error);
          showToast(errorMessage, "error");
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
        onError: (error) => {
          console.error("Error selling tokens:", error);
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
        onError: (error) => {
          console.error("Error redeeming tokens:", error);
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

  const totalPool = market.yesPool + market.noPool;

  return (
    <Card className="group cursor-pointer p-6 hover:bg-cyan-950/20">
      {/* Terminal Header */}
      <div className="cyber-mono text-xs flex items-center gap-4 mb-4 text-cyan-400/60">
        <span>[{new Date(market.createTime).toISOString().split('T')[0]}]</span>
        <span>PID: {String(market.id.slice(-5))}</span>
        <span className={`text-${market.isResolved ? 'green' : isClosed ? 'yellow' : 'green'}-400`}>
          [{market.isResolved ? 'RESOLVED' : isClosed ? 'CLOSED' : 'ACTIVE'}]
        </span>
        <Badge variant="secondary" className="text-pink-400">
          {market.category}
        </Badge>
      </div>

      {/* Market Statement */}
      <h3 className="cyber-audio text-2xl text-white mb-4 leading-tight group-hover:neon-text transition-all">
        {market.statement}
      </h3>

      {/* Creator Info */}
      <div className="cyber-mono text-xs text-cyan-400/60 mb-4">
        <span className="text-cyan-400/60">&gt; CREATOR:</span>{" "}
        <span className="text-cyan-400">{market.creator.slice(0, 6)}...{market.creator.slice(-4)}</span>
      </div>

      <CardContent className="p-0">
        {market.isResolved ? (
          <div className="mb-4">
            <div className="text-center py-4 px-6 bg-green-600/20 border border-green-600/50 rounded-lg">
              <p className="text-sm text-foreground mb-1">Resolved</p>
              <p className="text-2xl font-bold">
                {market.outcome ? "YES" : "NO"}
              </p>
            </div>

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
          </div>
        ) : (
          <>
            {/* Data Grid */}
            <div className="grid grid-cols-4 gap-4 mb-4">
              <div className="border border-cyan-400/30 p-3 bg-cyan-950/20">
                <div className="cyber-mono text-xs text-cyan-400/60 mb-1">PROBABILITY</div>
                <div className="cyber-title text-3xl text-cyan-400 neon-text">
                  {yesOdds.toFixed(0)}<span className="text-lg">%</span>
                </div>
              </div>

              <div className="border border-pink-400/30 p-3 bg-pink-950/20">
                <div className="cyber-mono text-xs text-pink-400/60 mb-1">YES POOL</div>
                <div className="cyber-title text-2xl text-pink-400 neon-pink">
                  {(market.yesPool / 1_000_000_000).toFixed(2)}
                </div>
              </div>

              <div className="border border-green-400/30 p-3 bg-green-950/20">
                <div className="cyber-mono text-xs text-green-400/60 mb-1">NO POOL</div>
                <div className="cyber-title text-2xl text-green-400">
                  {(market.noPool / 1_000_000_000).toFixed(2)}
                </div>
              </div>

              <div className="border border-yellow-400/30 p-3 bg-yellow-950/20">
                <div className="cyber-mono text-xs text-yellow-400/60 mb-1">TOTAL</div>
                <div className="cyber-title text-2xl text-yellow-400">
                  {(totalPool / 1_000_000_000).toFixed(2)}
                </div>
              </div>
            </div>

            {/* Progress Bar - ASCII Style */}
            <div className="mb-4">
              <div className="cyber-mono text-xs text-cyan-400/60 mb-1">
                PREDICTION_CONFIDENCE: {yesOdds.toFixed(0)}%
              </div>
              <div className="flex items-center gap-2">
                <div className="flex-1 h-6 bg-black border border-cyan-400 relative overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-cyan-400 to-pink-500 transition-all duration-500"
                    style={{
                      width: `${yesOdds}%`,
                      boxShadow: `0 0 10px ${yesOdds > 50 ? '#00ffff' : '#ff00ff'}`,
                    }}
                  />
                  {/* ASCII Fill */}
                  <div className="absolute inset-0 flex items-center px-1 cyber-mono text-xs text-white mix-blend-difference">
                    {Array(Math.floor(yesOdds / 5)).fill('█').join('')}
                  </div>
                </div>
                <span className="cyber-mono text-cyan-400 text-sm">[{yesOdds.toFixed(0)}%]</span>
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
                <div className="flex gap-3">
                  <Button
                    onClick={() => setStakeSide(true)}
                    variant={stakeSide ? "success" : "outline"}
                    className="flex-1"
                  >
                    &gt; YES
                  </Button>
                  <Button
                    onClick={() => setStakeSide(false)}
                    variant={!stakeSide ? "destructive" : "outline"}
                    className="flex-1"
                  >
                    &gt; NO
                  </Button>
                </div>

                <div className="flex gap-3">
                  <Input
                    type="number"
                    value={stakeAmount}
                    onChange={(e) => setStakeAmount(e.target.value)}
                    placeholder="AMOUNT_IN_SUI"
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
                        BUYING...
                      </span>
                    ) : (
                      "&gt; EXECUTE_TRADE()"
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
