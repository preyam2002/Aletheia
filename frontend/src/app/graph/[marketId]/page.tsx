"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  Area,
  AreaChart,
} from "recharts";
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
} from "lucide-react";
import { useProbabilityHistory } from "@/hooks/useProbabilityHistory";
import { CommentSection } from "@/components/CommentSection";
import { AIMarketAdvice } from "@/components/AIMarketAdvice";
import { MarketChart } from "@/components/MarketChart";
import { ShareMarketCard } from "@/components/ShareMarketCard";
import { MarketResolution } from "@/components/MarketResolution";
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
import { calculateTotalCost, getTreasuryId } from "@/lib/fees";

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
  closeTime: number;
  resolveTime: number;
  isResolved?: boolean;
  outcome?: boolean;
}

export default function GraphPage() {
  const params = useParams();
  const router = useRouter();
  const marketId = params.marketId as string;
  const [market, setMarket] = useState<Market | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [chartType, setChartType] = useState<"line" | "area">("area");
  const { data, loading: historyLoading, refetch: refetchProbabilityHistory } = useProbabilityHistory(
    marketId,
    500
  );

  // Trading state
  const account = useCurrentAccount();
  const { mutate: signAndExecute } = useSignAndExecuteTransaction();
  const { showToast } = useToast();
  const [buyAmount, setBuyAmount] = useState("");
  const [buyingSide, setBuyingSide] = useState<boolean>(true); // true = YES
  const [isBuying, setIsBuying] = useState(false);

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

  useEffect(() => {
    if (marketId) {
      fetchMarket();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [marketId]);

  const chartData = data.map((snapshot) => ({
    time: new Date(snapshot.timestamp).toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }),
    timestamp: snapshot.timestamp,
    yes: snapshot.probabilityYes / 100,
    no: (10000 - snapshot.probabilityYes) / 100,
  }));

  const currentYes =
    chartData.length > 0 ? chartData[chartData.length - 1].yes : 50;
  const currentNo =
    chartData.length > 0 ? chartData[chartData.length - 1].no : 50;
  const change24h = chartData.length > 1 ? currentYes - chartData[0].yes : 0;

  const isClosed = market ? Date.now() > market.closeTime : false;
  const isResolved = market?.isResolved || false;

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
      showToast("Treasury not configured. Please contact support.", "error");
      return;
    }

    setIsBuying(true);

    // Calculate total cost including fee
    const { total } = calculateTotalCost(amount);
    const totalMist = Math.floor(total * 1_000_000_000);

    const tx = new Transaction();
    const [coin] = tx.splitCoins(tx.gas, [tx.pure.u64(totalMist)]);

    // Calculate approximate quantity (simplified)
    const quantity = Math.floor(amount * 1_000_000_000);

    if (buyingSide) {
      tx.moveCall({
        target: `${PACKAGE_ID}::lmsr_simple::buy_yes`,
        arguments: [
          tx.object(marketId),
          tx.object(treasuryId),
          tx.pure.u64(quantity),
          coin,
        ],
      });
    } else {
      tx.moveCall({
        target: `${PACKAGE_ID}::lmsr_simple::buy_no`,
        arguments: [
          tx.object(marketId),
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

  if (loading) {
    return (
      <div className="min-h-screen p-4 md:p-8 lg:ml-64 pb-20 lg:pb-8">
        <div className="max-w-7xl mx-auto">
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
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen p-4 md:p-8 lg:ml-64 pb-20 lg:pb-8">
        <div className="max-w-7xl mx-auto">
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
      </div>
    );
  }

  if (!market) {
    return (
      <div className="min-h-screen p-4 md:p-8 lg:ml-64 pb-20 lg:pb-8">
        <div className="max-w-7xl mx-auto">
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
      </div>
    );
  }

  return (
    <div className="min-h-screen p-4 md:p-8 lg:ml-64 pb-20 lg:pb-8">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="mb-6"
        >
          <Button
            variant="ghost"
            size="sm"
            onClick={() => router.back()}
            className="mb-4"
          >
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back to Markets
          </Button>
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
          <Card className="glassmorphic mb-6 shadow-xl hover:shadow-2xl transition-shadow duration-300">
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
                    value: chartData.length,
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
                      <div className="glassmorphic p-4 rounded-lg hover:shadow-lg transition-all duration-300 border border-border/50">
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

        {/* Share Market Card */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.2 }}
          className="mb-6"
        >
          <Card className="glassmorphic shadow-xl hover:shadow-2xl transition-shadow duration-300">
            <CardHeader>
              <CardTitle className="text-lg font-bold">Share This Market</CardTitle>
              <p className="text-sm text-muted-foreground mt-1">
                Share this prediction market with your network
              </p>
            </CardHeader>
            <CardContent>
              <ShareMarketCard
                marketId={marketId}
                statement={market.statement}
                probability={market.probabilityYes}
              />
            </CardContent>
          </Card>
        </motion.div>

        {/* Trading Section */}
        {!isClosed && !isResolved && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.25 }}
          >
            <Card className="glassmorphic mb-6 shadow-xl hover:shadow-2xl transition-shadow duration-300">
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
          </motion.div>
        )}

        {/* Market Resolution */}
        {(isClosed || isResolved) && (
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

        {/* Chart Controls */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.3 }}
          className="flex gap-2 mb-4"
        >
          <Button
            variant={chartType === "area" ? "default" : "outline"}
            size="sm"
            onClick={() => setChartType("area")}
          >
            Area Chart
          </Button>
          <Button
            variant={chartType === "line" ? "default" : "outline"}
            size="sm"
            onClick={() => setChartType("line")}
          >
            Line Chart
          </Button>
        </motion.div>

        {/* Chart Card */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.4 }}
        >
          <Card className="glassmorphic mb-6 shadow-xl hover:shadow-2xl transition-shadow duration-300">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <BarChart3 className="w-5 h-5 text-primary" />
                Probability History
              </CardTitle>
              <p className="text-sm text-muted-foreground mt-1">
                Market probability tracking over time
              </p>
            </CardHeader>
            <CardContent>
              {historyLoading ? (
                <div className="h-[500px]">
                  <LoadingState message="Loading chart data..." />
                </div>
              ) : chartData.length === 0 ? (
                <div className="h-[500px] flex flex-col items-center justify-center">
                  <BarChart3 className="w-16 h-16 text-muted-foreground mb-4" />
                  <p className="text-muted-foreground text-lg font-medium">
                    No historical data available yet
                  </p>
                  <p className="text-sm text-muted-foreground mt-2">
                    Data will appear as the market receives trades
                  </p>
                </div>
              ) : (
                <ResponsiveContainer width="100%" height={500}>
                  {chartType === "area" ? (
                    <AreaChart data={chartData}>
                      <defs>
                        <linearGradient
                          id="colorYes"
                          x1="0"
                          y1="0"
                          x2="0"
                          y2="1"
                        >
                          <stop
                            offset="5%"
                            stopColor="#10b981"
                            stopOpacity={0.6}
                          />
                          <stop
                            offset="95%"
                            stopColor="#10b981"
                            stopOpacity={0.05}
                          />
                        </linearGradient>
                        <linearGradient
                          id="colorNo"
                          x1="0"
                          y1="0"
                          x2="0"
                          y2="1"
                        >
                          <stop
                            offset="5%"
                            stopColor="#ef4444"
                            stopOpacity={0.6}
                          />
                          <stop
                            offset="95%"
                            stopColor="#ef4444"
                            stopOpacity={0.05}
                          />
                        </linearGradient>
                      </defs>
                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke="hsl(var(--border))"
                        opacity={0.3}
                      />
                      <XAxis
                        dataKey="time"
                        stroke="hsl(var(--muted-foreground))"
                        style={{ fontSize: "12px" }}
                      />
                      <YAxis
                        domain={[0, 100]}
                        stroke="hsl(var(--muted-foreground))"
                        style={{ fontSize: "12px" }}
                        tickFormatter={(value) => `${value}%`}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "hsl(var(--card))",
                          border: "1px solid hsl(var(--border))",
                          borderRadius: "8px",
                          backdropFilter: "blur(20px)",
                        }}
                        labelStyle={{ color: "hsl(var(--foreground))" }}
                        formatter={(value: number) => [
                          `${value.toFixed(2)}%`,
                          "",
                        ]}
                      />
                      <Legend />
                      <Area
                        type="monotone"
                        dataKey="yes"
                        stroke="#10b981"
                        fillOpacity={1}
                        fill="url(#colorYes)"
                        strokeWidth={3}
                        name="YES Probability"
                      />
                      <Area
                        type="monotone"
                        dataKey="no"
                        stroke="#ef4444"
                        fillOpacity={1}
                        fill="url(#colorNo)"
                        strokeWidth={3}
                        name="NO Probability"
                      />
                    </AreaChart>
                  ) : (
                    <LineChart data={chartData}>
                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke="hsl(var(--border))"
                        opacity={0.3}
                      />
                      <XAxis
                        dataKey="time"
                        stroke="hsl(var(--muted-foreground))"
                        style={{ fontSize: "12px" }}
                      />
                      <YAxis
                        domain={[0, 100]}
                        stroke="hsl(var(--muted-foreground))"
                        style={{ fontSize: "12px" }}
                        tickFormatter={(value) => `${value}%`}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "hsl(var(--card))",
                          border: "1px solid hsl(var(--border))",
                          borderRadius: "8px",
                          backdropFilter: "blur(20px)",
                        }}
                        labelStyle={{ color: "hsl(var(--foreground))" }}
                        formatter={(value: number) => [
                          `${value.toFixed(2)}%`,
                          "",
                        ]}
                      />
                      <Legend />
                      <Line
                        type="monotone"
                        dataKey="yes"
                        stroke="#10b981"
                        strokeWidth={3}
                        name="YES Probability"
                        dot={false}
                      />
                      <Line
                        type="monotone"
                        dataKey="no"
                        stroke="#ef4444"
                        strokeWidth={3}
                        name="NO Probability"
                        dot={false}
                      />
                    </LineChart>
                  )}
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>
        </motion.div>

        {/* Advanced Market Chart */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.45 }}
          className="mb-6"
        >
          <MarketChart
            marketId={marketId}
            currentProbability={market.probabilityYes}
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
            currentProbability={market.probabilityYes}
          />
        </motion.div>

        {/* Comments Section */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.55 }}
        >
          <Card className="glassmorphic shadow-xl hover:shadow-2xl transition-shadow duration-300">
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
      </div>
    </div>
  );
}
