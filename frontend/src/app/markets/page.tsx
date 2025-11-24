"use client";

import { motion } from "framer-motion";
import { MarketList } from "@/components/MarketList";
import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Sparkles, Users, Activity } from "lucide-react";
import {
  useCurrentAccount,
  useSignAndExecuteTransaction,
} from "@mysten/dapp-kit";
import { Transaction } from "@mysten/sui/transactions";
import { PACKAGE_ID } from "@/lib/suiClient";
import { Badge } from "@/components/ui/badge";
import { useAdmin } from "@/contexts/AdminContext";
import { useToast } from "@/hooks/useToast";
import { Spinner } from "@/components/ui/spinner";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4001";

interface RecommendedMarket {
  marketId: string;
  tradeCount: number;
  traderCount: number;
}

export default function Home() {
  const account = useCurrentAccount();
  const { isAdmin } = useAdmin();
  const { mutate: signAndExecute } = useSignAndExecuteTransaction();
  const { showToast } = useToast();
  const [recommendedMarkets, setRecommendedMarkets] = useState<
    RecommendedMarket[]
  >([]);
  const [isCreatingQuickMarket, setIsCreatingQuickMarket] = useState(false);
  const [isCreatingMultiOutcomeMarket, setIsCreatingMultiOutcomeMarket] =
    useState(false);

  useEffect(() => {
    if (account?.address) {
      fetchRecommendedMarkets();
    }
  }, [account?.address]);

  const fetchRecommendedMarkets = async () => {
    if (!account?.address) return;

    try {
      const response = await fetch(
        `${API_URL}/api/social/recommended-markets/${account.address}?limit=6`
      );
      const data = await response.json();
      setRecommendedMarkets(data.markets || []);
    } catch (error) {
      console.error("Error fetching recommended markets:", error);
    }
  };

  const createQuickMarket = async () => {
    if (!account) {
      showToast("Please connect your wallet first", "error");
      return;
    }

    setIsCreatingQuickMarket(true);

    try {
      // Default values: b=1, sui=1
      const now = Date.now();
      const closeTime = now + 10 * 60 * 1000; // 10 minutes from now
      const resolveTime = now + 15 * 60 * 1000; // 15 minutes from now
      const testStatement = `Quick Market ${new Date().toLocaleString()}`;
      const testWalrusCid = "quick-market-" + Date.now();
      const liquidityParam = Math.floor(1 * 1_000_000_000); // b = 1 SUI = 1,000,000,000 MIST
      const fundingSUI = 1_000_000_000; // 1 SUI

      const tx = new Transaction();
      const [fundingCoin] = tx.splitCoins(tx.gas, [tx.pure.u64(fundingSUI)]);

      tx.moveCall({
        target: `${PACKAGE_ID}::lmsr_market::create_binary_market`,
        arguments: [
          tx.pure.string(testStatement),
          tx.pure.u64(closeTime),
          tx.pure.u64(resolveTime),
          tx.pure.string(testWalrusCid),
          tx.pure.u64(liquidityParam),
          fundingCoin,
        ],
      });

      // Set gas budget
      tx.setGasBudget(10_000_000); // 0.01 SUI

      signAndExecute(
        { transaction: tx as any },
        {
          onSuccess: (result) => {
            console.log("Quick market created:", result);
            showToast("Quick market created successfully! 🎉", "success");
            setIsCreatingQuickMarket(false);
            // Refresh the page or markets list after a short delay
            setTimeout(() => {
              window.location.reload();
            }, 2000);
          },
          onError: (error) => {
            console.error("Error creating quick market:", error);
            showToast("Error creating quick market: " + error.message, "error");
            setIsCreatingQuickMarket(false);
          },
        }
      );
    } catch (error: any) {
      console.error("Error in quick market creation:", error);
      showToast("Failed to create quick market: " + error.message, "error");
      setIsCreatingQuickMarket(false);
    }
  };

  const createQuickMultiOutcomeMarket = async () => {
    if (!account) {
      showToast("Please connect your wallet first", "error");
      return;
    }

    setIsCreatingMultiOutcomeMarket(true);

    try {
      // Default values: b=1, sui=2, 3 outcomes
      const now = Date.now();
      const closeTime = now + 10 * 60 * 1000; // 10 minutes from now
      const resolveTime = now + 15 * 60 * 1000; // 15 minutes from now
      const testStatement = `Quick Multi-Outcome Market ${new Date().toLocaleString()}`;
      const testWalrusCid = "quick-multi-market-" + Date.now();
      const liquidityParam = Math.floor(1 * 1_000_000_000); // b = 1 SUI = 1,000,000,000 MIST
      const fundingSUI = 2_500_000_000; // 2 SUI
      const outcomes = ["Option A", "Option B", "Option C"]; // Default 3 outcomes

      const tx = new Transaction();
      const [fundingCoin] = tx.splitCoins(tx.gas, [tx.pure.u64(fundingSUI)]);

      // Set gas budget before moveCall to prevent automatic budget calculation issues
      tx.setGasBudget(20_000_000); // 0.02 SUI

      tx.moveCall({
        target: `${PACKAGE_ID}::lmsr_market::create_market`,
        arguments: [
          tx.pure.string(testStatement),
          tx.pure.vector("string", outcomes),
          tx.pure.u64(closeTime),
          tx.pure.u64(resolveTime),
          tx.pure.string(testWalrusCid),
          tx.pure.u64(liquidityParam),
          fundingCoin,
        ],
      });

      signAndExecute(
        { transaction: tx as any },
        {
          onSuccess: (result) => {
            console.log("Quick multi-outcome market created:", result);
            showToast(
              "Quick multi-outcome market created successfully! 🎉",
              "success"
            );
            setIsCreatingMultiOutcomeMarket(false);
            // Refresh the page or markets list after a short delay
            setTimeout(() => {
              window.location.reload();
            }, 2000);
          },
          onError: (error) => {
            console.error("Error creating quick multi-outcome market:", error);
            showToast(
              "Error creating quick multi-outcome market: " + error.message,
              "error"
            );
            setIsCreatingMultiOutcomeMarket(false);
          },
        }
      );
    } catch (error: any) {
      console.error("Error in quick multi-outcome market creation:", error);
      showToast(
        "Failed to create quick multi-outcome market: " + error.message,
        "error"
      );
      setIsCreatingMultiOutcomeMarket(false);
    }
  };

  return (
    <>
      {/* Recommended Markets Section */}
      {recommendedMarkets.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.5 }}
          className="mb-8"
        >
          <Card className="glassmorphic border-primary/20 !bg-background/60">
            <CardHeader>
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div className="flex items-center gap-2 flex-wrap">
                  <Sparkles className="h-5 w-5 text-primary flex-shrink-0" />
                  <CardTitle className="text-base sm:text-lg">
                    Recommended For You
                  </CardTitle>
                  <Badge variant="secondary" className="ml-0 sm:ml-2">
                    {recommendedMarkets.length} markets
                  </Badge>
                </div>
                <Link href="/feed" className="w-full sm:w-auto">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="w-full sm:w-auto"
                  >
                    View All →
                  </Button>
                </Link>
              </div>
              <CardDescription className="text-xs sm:text-sm mt-2">
                Markets where traders you follow are actively trading
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
                {recommendedMarkets.map((market) => (
                  <Link
                    key={market.marketId}
                    href={`/market/${market.marketId}`}
                  >
                    <Card className="glassmorphic hover:border-primary/50 transition-all cursor-pointer h-full !bg-background/60">
                      <CardContent className="p-4">
                        <div className="space-y-3">
                          <div className="flex items-start justify-between gap-2">
                            <Badge
                              variant="outline"
                              className="text-xs flex-shrink-0"
                            >
                              Hot
                            </Badge>
                            <div className="flex gap-2 text-xs text-muted-foreground">
                              <span className="flex items-center gap-1">
                                <Users className="h-3 w-3 flex-shrink-0" />
                                {market.traderCount}
                              </span>
                              <span className="flex items-center gap-1">
                                <Activity className="h-3 w-3 flex-shrink-0" />
                                {market.tradeCount}
                              </span>
                            </div>
                          </div>
                          <p className="text-sm font-medium font-mono truncate">
                            {market.marketId.slice(0, 12)}...
                            {market.marketId.slice(-8)}
                          </p>
                          <div className="text-xs text-muted-foreground break-words">
                            {market.traderCount}{" "}
                            {market.traderCount === 1 ? "trader" : "traders"}{" "}
                            you follow
                            {market.tradeCount > 1 &&
                              ` · ${market.tradeCount} recent trades`}
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  </Link>
                ))}
              </div>
            </CardContent>
          </Card>
        </motion.div>
      )}

      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.3, delay: 0.3 }}
      >
        <MarketList
          leftAction={
            <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center w-full sm:w-auto">
              {/* <Button
                onClick={createQuickMarket}
                disabled={!account || isCreatingQuickMarket}
                size="lg"
                variant="outline"
                className="w-full sm:w-auto text-xs sm:text-sm"
              >
                {isCreatingQuickMarket ? (
                  <span className="flex items-center gap-2 justify-center">
                    <Spinner size="sm" />
                    <span className="hidden xs:inline">Creating...</span>
                    <span className="xs:hidden">...</span>
                  </span>
                ) : (
                  <>
                    <span className="hidden sm:inline">
                      ⚡ QUICK MARKET (b=1, sui=1)
                    </span>
                    <span className="sm:hidden">⚡ QUICK MARKET</span>
                  </>
                )}
              </Button>
              <Button
                onClick={createQuickMultiOutcomeMarket}
                disabled={!account || isCreatingMultiOutcomeMarket}
                size="lg"
                variant="outline"
                className="w-full sm:w-auto text-xs sm:text-sm"
              >
                {isCreatingMultiOutcomeMarket ? (
                  <span className="flex items-center gap-2 justify-center">
                    <Spinner size="sm" />
                    <span className="hidden xs:inline">Creating...</span>
                    <span className="xs:hidden">...</span>
                  </span>
                ) : (
                  <>
                    <span className="hidden sm:inline">
                      🎯 QUICK MULTI-OUTCOME (3 options)
                    </span>
                    <span className="sm:hidden">🎯 MULTI-OUTCOME</span>
                  </>
                )}
              </Button> */}
              {isAdmin && (
                <Link href="/create-market" className="w-full sm:w-auto">
                  <Button
                    size="lg"
                    className="w-full sm:w-auto text-xs sm:text-sm"
                  >
                    <span className="hidden sm:inline">CREATE NEW MARKET</span>
                    <span className="sm:hidden">CREATE MARKET</span>
                  </Button>
                </Link>
              )}
            </div>
          }
        />
      </motion.div>
    </>
  );
}
