"use client";

import { WalletButton } from "@/components/WalletButton";
import { CreateMarketForm } from "@/components/CreateMarketForm";
import { LMSRCreateMarketForm } from "@/components/LMSRCreateMarketForm";
import { BinaryMarketForm } from "@/components/BinaryMarketForm";
import { MarketDiscovery } from "@/components/MarketDiscovery";
import { useMarkets } from "@/hooks/useMarkets";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { LoadingState } from "@/components/ui/loading-state";
import { ErrorState } from "@/components/ui/error-state";
import {
  useCurrentAccount,
  useSignAndExecuteTransaction,
} from "@mysten/dapp-kit";
import { Transaction } from "@mysten/sui/transactions";
import { PACKAGE_ID } from "@/lib/suiClient";
import { useToast } from "@/hooks/useToast";
import { Spinner } from "@/components/ui/spinner";

export default function MarketsPage() {
  const [showCreateForm, setShowCreateForm] = useState(false);
  const { markets, loading, error, refetch } = useMarkets();
  const account = useCurrentAccount();
  const { mutate: signAndExecute } = useSignAndExecuteTransaction();
  const { showToast } = useToast();
  const [isCreatingTestMarket, setIsCreatingTestMarket] = useState(false);

  const createTestMarket = async () => {
    if (!account) {
      showToast("Please connect your wallet first", "error");
      return;
    }

    setIsCreatingTestMarket(true);

    try {
      // Default test market values - one-click creation with defaults
      const now = Date.now();
      const closeTime = now + 24 * 60 * 60 * 1000; // 1 day from now
      const resolveTime = closeTime + 24 * 60 * 60 * 1000; // 2 days from now
      const testStatement = `Test Market ${new Date().toLocaleString()}`;
      const testWalrusCid = "test-market-no-walrus-" + Date.now(); // Skip Walrus upload
      const liquidityParam = Math.floor(0.1 * 1_000_000_000); // b = 0.1 SUI = 100,000,000 MIST
      const fundingSUI = 1_000_000_000; // 1 SUI (minimum for b = 0.1)

      const tx = new Transaction();
      const [fundingCoin] = tx.splitCoins(tx.gas, [tx.pure.u64(fundingSUI)]);

      // Set gas budget to prevent automatic budget calculation issues
      tx.setGasBudget(20_000_000); // 0.02 SUI

      tx.moveCall({
        target: `${PACKAGE_ID}::lmsr_simple::create_market`,
        arguments: [
          tx.pure.string(testStatement),
          tx.pure.u64(closeTime),
          tx.pure.u64(resolveTime),
          tx.pure.string(testWalrusCid),
          tx.pure.u64(liquidityParam),
          fundingCoin,
        ],
      });

      signAndExecute(
        { transaction: tx },
        {
          onSuccess: (result) => {
            console.log("Test market created:", result);
            showToast("Test market created successfully! 🎉", "success");
            setIsCreatingTestMarket(false);
            // Refresh markets list
            setTimeout(() => refetch(), 2000);
          },
          onError: (error) => {
            console.error("Error creating test market:", error);
            showToast("Error creating test market: " + error.message, "error");
            setIsCreatingTestMarket(false);
          },
        }
      );
    } catch (error: any) {
      console.error("Error in test market creation:", error);
      showToast("Failed to create test market: " + error.message, "error");
      setIsCreatingTestMarket(false);
    }
  };

  return (
    <main className="min-h-screen p-4 md:p-8 lg:ml-64 pb-20 lg:pb-8">
      <div className="max-w-7xl mx-auto">
        <header className="mb-12">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-8">
            <div>
              <h1 className="text-4xl md:text-5xl font-bold mb-2 bg-gradient-to-r from-blue-400 to-purple-600 bg-clip-text text-transparent">
                Aletheia Markets
              </h1>
              <p className="text-lg md:text-xl text-muted-foreground">
                Prediction Markets with Bounded Loss
              </p>
            </div>
            <WalletButton />
          </div>

          <div className="grid gap-4 md:gap-6 md:grid-cols-3 mb-8">
            <Card className="">
              <CardHeader>
                <CardTitle>Bounded Loss</CardTitle>
                <CardDescription>
                  Maximum loss is predictable: b × ln(2) ≈ 0.693b
                </CardDescription>
              </CardHeader>
            </Card>

            <Card className="">
              <CardHeader>
                <CardTitle>Auto-Balanced Prices</CardTitle>
                <CardDescription>
                  P(YES) + P(NO) = 100% always, no arbitrage needed
                </CardDescription>
              </CardHeader>
            </Card>

            <Card className="">
              <CardHeader>
                <CardTitle>Real-Time Tracking</CardTitle>
                <CardDescription>
                  Probability graphs and trade history
                </CardDescription>
              </CardHeader>
            </Card>
          </div>

          <div className="flex flex-col sm:flex-row gap-4 justify-center items-center">
            <Button
              onClick={createTestMarket}
              disabled={!account || isCreatingTestMarket}
              size="lg"
              variant="outline"
              className="min-h-12"
            >
              {isCreatingTestMarket ? (
                <span className="flex items-center gap-2">
                  <Spinner size="sm" />
                  Creating Test Market...
                </span>
              ) : (
                "⚡ Quick Test Market (b=0.1, 1 SUI)"
              )}
            </Button>
            <Button
              onClick={() => setShowCreateForm(!showCreateForm)}
              size="lg"
              className="min-h-12"
            >
              {showCreateForm ? "Hide Form" : "Create New LMSR Market"}
            </Button>
          </div>
        </header>

        {showCreateForm && (
          <div className="mb-12">
            <BinaryMarketForm />
          </div>
        )}

        {loading ? (
          <LoadingState
            message="Loading markets from blockchain..."
            size="lg"
          />
        ) : error ? (
          <ErrorState
            title="Failed to Load Markets"
            message={error}
            onRetry={refetch}
            retryLabel="Reload Markets"
            type={
              error.includes("network") || error.includes("connection")
                ? "network"
                : "error"
            }
          />
        ) : (
          <div>
            <MarketDiscovery markets={markets} onRefresh={refetch} />
          </div>
        )}
      </div>
    </main>
  );
}
