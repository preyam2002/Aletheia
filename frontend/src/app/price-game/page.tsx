"use client";

import { useState, useEffect } from "react";
import { useCurrentAccount, useSignAndExecuteTransaction } from "@mysten/dapp-kit";
import { Transaction } from "@mysten/sui/transactions";
import { motion, AnimatePresence } from "framer-motion";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TrendingUp, TrendingDown, Clock, DollarSign, Zap, Trophy, Info } from "lucide-react";
import { useToast } from "@/hooks/useToast";
import { PriceChart } from "@/components/PriceChart";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const PACKAGE_ID = process.env.NEXT_PUBLIC_PACKAGE_ID || "";

type Asset = "SUI" | "SOL" | "ETH";
type Prediction = "UP" | "DOWN";

interface GameSession {
  asset: Asset;
  startPrice: number;
  prediction: Prediction | null;
  betAmount: number;
  startTime: number;
  duration: number; // in seconds
}

interface PriceData {
  timestamp: number;
  price: number;
}

export default function PriceGamePage() {
  const account = useCurrentAccount();
  const { mutate: signAndExecute } = useSignAndExecuteTransaction();
  const { showToast } = useToast();

  const [selectedAsset, setSelectedAsset] = useState<Asset>("SUI");
  const [betAmount, setBetAmount] = useState("10");
  const [gameSession, setGameSession] = useState<GameSession | null>(null);
  const [currentPrice, setCurrentPrice] = useState<number>(0);
  const [priceHistory, setPriceHistory] = useState<PriceData[]>([]);
  const [timeRemaining, setTimeRemaining] = useState<number>(0);
  const [totalWins, setTotalWins] = useState(0);
  const [totalLosses, setTotalLosses] = useState(0);
  const [winStreak, setWinStreak] = useState(0);

  // Simulate price updates (in production, use real price feeds)
  useEffect(() => {
    const interval = setInterval(() => {
      // Simulate price movement
      const basePrices = { SUI: 3.5, SOL: 180, ETH: 3800 };
      const volatility = { SUI: 0.02, SOL: 0.03, ETH: 0.025 };

      const basePrice = basePrices[selectedAsset];
      const change = (Math.random() - 0.5) * 2 * volatility[selectedAsset];
      const newPrice = basePrice * (1 + change);

      setCurrentPrice(newPrice);

      setPriceHistory(prev => {
        const newHistory = [...prev, { timestamp: Date.now(), price: newPrice }];
        // Keep last 100 data points
        return newHistory.slice(-100);
      });
    }, 1000); // Update every second

    return () => clearInterval(interval);
  }, [selectedAsset]);

  // Countdown timer
  useEffect(() => {
    if (!gameSession) return;

    const interval = setInterval(() => {
      const elapsed = Math.floor((Date.now() - gameSession.startTime) / 1000);
      const remaining = gameSession.duration - elapsed;

      if (remaining <= 0) {
        finishGame();
      } else {
        setTimeRemaining(remaining);
      }
    }, 100);

    return () => clearInterval(interval);
  }, [gameSession]);

  const startGame = async (prediction: Prediction) => {
    if (!account) {
      showToast("Please connect your wallet", "error");
      return;
    }

    if (!betAmount || parseFloat(betAmount) <= 0) {
      showToast("Please enter a valid bet amount", "error");
      return;
    }

    try {
      // In production, create on-chain game session
      const session: GameSession = {
        asset: selectedAsset,
        startPrice: currentPrice,
        prediction,
        betAmount: parseFloat(betAmount),
        startTime: Date.now(),
        duration: 30, // 30 seconds
      };

      setGameSession(session);
      setTimeRemaining(30);
      showToast(`Game started! Predicting ${prediction} for ${selectedAsset}`, "success");
    } catch (error: any) {
      showToast("Failed to start game: " + error.message, "error");
    }
  };

  const finishGame = () => {
    if (!gameSession) return;

    const priceChange = currentPrice - gameSession.startPrice;
    const predictedUp = gameSession.prediction === "UP";
    const actualUp = priceChange > 0;

    const won = predictedUp === actualUp;

    if (won) {
      setTotalWins(prev => prev + 1);
      setWinStreak(prev => prev + 1);
      showToast(
        `You won ${gameSession.betAmount * 1.95} SUI! 🎉`,
        "success"
      );
    } else {
      setTotalLosses(prev => prev + 1);
      setWinStreak(0);
      showToast(
        `You lost ${gameSession.betAmount} SUI. Try again!`,
        "error"
      );
    }

    setGameSession(null);
  };

  const formatTime = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const priceChangePercent = gameSession
    ? ((currentPrice - gameSession.startPrice) / gameSession.startPrice) * 100
    : 0;

  return (
    <main className="min-h-screen p-4 md:p-8 lg:ml-64 pb-20 lg:pb-8">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-8"
        >
          <div className="flex items-center gap-3 mb-2">
            <Zap className="h-8 w-8 text-primary" />
            <h1 className="text-4xl font-bold gradient-text-animated">
              Price Prediction Game
            </h1>
          </div>
          <p className="text-lg text-muted-foreground">
            Predict if crypto prices will go UP or DOWN in 30 seconds!
          </p>
        </motion.div>

        <div className="grid lg:grid-cols-3 gap-6">
          {/* Left Column - Stats */}
          <div className="space-y-4">
            {/* Stats Card */}
            <Card className="glassmorphic">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Trophy className="h-5 w-5 text-yellow-500" />
                  Your Stats
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex justify-between items-center">
                  <span className="text-sm text-muted-foreground">Wins</span>
                  <span className="text-lg font-bold text-green-500">{totalWins}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-sm text-muted-foreground">Losses</span>
                  <span className="text-lg font-bold text-red-500">{totalLosses}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-sm text-muted-foreground">Win Rate</span>
                  <span className="text-lg font-bold font-data">
                    {totalWins + totalLosses > 0
                      ? ((totalWins / (totalWins + totalLosses)) * 100).toFixed(1)
                      : "0"}%
                  </span>
                </div>
                <div className="flex justify-between items-center pt-2 border-t border-border">
                  <span className="text-sm text-muted-foreground">Win Streak</span>
                  <Badge variant={winStreak > 0 ? "default" : "outline"}>
                    {winStreak} 🔥
                  </Badge>
                </div>
              </CardContent>
            </Card>

            {/* How to Play */}
            <Card className="glassmorphic">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Info className="h-4 w-4" />
                  How to Play
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs space-y-2 text-muted-foreground">
                <p>1. Choose SUI, SOL, or ETH</p>
                <p>2. Enter your bet amount</p>
                <p>3. Predict UP ⬆ or DOWN ⬇</p>
                <p>4. Wait 30 seconds</p>
                <p>5. Win 1.95x if correct!</p>

                <Alert className="mt-3">
                  <AlertDescription className="text-xs">
                    <strong>Tip:</strong> Watch the chart patterns and use technical analysis to improve your predictions!
                  </AlertDescription>
                </Alert>
              </CardContent>
            </Card>
          </div>

          {/* Center Column - Chart & Game */}
          <div className="lg:col-span-2 space-y-4">
            {/* Asset Selection */}
            <Card className="glassmorphic">
              <CardContent className="p-4">
                <Tabs value={selectedAsset} onValueChange={(v) => setSelectedAsset(v as Asset)}>
                  <TabsList className="grid w-full grid-cols-3">
                    <TabsTrigger value="SUI">
                      <div className="flex items-center gap-2">
                        <span className="text-lg">◎</span>
                        SUI
                      </div>
                    </TabsTrigger>
                    <TabsTrigger value="SOL">
                      <div className="flex items-center gap-2">
                        <span className="text-lg">◎</span>
                        SOL
                      </div>
                    </TabsTrigger>
                    <TabsTrigger value="ETH">
                      <div className="flex items-center gap-2">
                        <span className="text-lg">Ξ</span>
                        ETH
                      </div>
                    </TabsTrigger>
                  </TabsList>
                </Tabs>
              </CardContent>
            </Card>

            {/* Price Display */}
            <Card className="glassmorphic">
              <CardContent className="p-6">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <p className="text-sm text-muted-foreground mb-1">Current Price</p>
                    <p className="text-3xl font-bold font-data">
                      ${currentPrice.toFixed(2)}
                    </p>
                  </div>
                  {gameSession && (
                    <div className="text-right">
                      <p className="text-sm text-muted-foreground mb-1">Change</p>
                      <p
                        className={`text-2xl font-bold font-data ${
                          priceChangePercent >= 0 ? "text-green-500" : "text-red-500"
                        }`}
                      >
                        {priceChangePercent >= 0 ? "+" : ""}
                        {priceChangePercent.toFixed(3)}%
                      </p>
                    </div>
                  )}
                </div>

                {/* Chart */}
                <div className="h-64 bg-muted/20 rounded-lg flex items-center justify-center">
                  <PriceChart data={priceHistory} height={256} />
                </div>
              </CardContent>
            </Card>

            {/* Game Controls */}
            <Card className="glassmorphic">
              <CardContent className="p-6">
                <AnimatePresence mode="wait">
                  {!gameSession ? (
                    <motion.div
                      key="setup"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="space-y-4"
                    >
                      <div className="space-y-2">
                        <Label htmlFor="betAmount">Bet Amount (SUI)</Label>
                        <Input
                          id="betAmount"
                          type="number"
                          value={betAmount}
                          onChange={(e) => setBetAmount(e.target.value)}
                          placeholder="Enter amount"
                          min="0.1"
                          step="0.1"
                        />
                        <p className="text-xs text-muted-foreground">
                          Win: {(parseFloat(betAmount || "0") * 1.95).toFixed(2)} SUI (1.95x)
                        </p>
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                        <Button
                          onClick={() => startGame("UP")}
                          size="lg"
                          className="bg-green-500 hover:bg-green-600 text-white"
                          disabled={!account}
                        >
                          <TrendingUp className="h-5 w-5 mr-2" />
                          Predict UP
                        </Button>
                        <Button
                          onClick={() => startGame("DOWN")}
                          size="lg"
                          className="bg-red-500 hover:bg-red-600 text-white"
                          disabled={!account}
                        >
                          <TrendingDown className="h-5 w-5 mr-2" />
                          Predict DOWN
                        </Button>
                      </div>

                      {!account && (
                        <Alert>
                          <AlertDescription className="text-xs">
                            Connect your wallet to start playing
                          </AlertDescription>
                        </Alert>
                      )}
                    </motion.div>
                  ) : (
                    <motion.div
                      key="active"
                      initial={{ opacity: 0, scale: 0.9 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.9 }}
                      className="space-y-4"
                    >
                      <div className="text-center">
                        <div className="inline-flex items-center gap-2 px-4 py-2 bg-primary/20 rounded-full mb-4">
                          <Clock className="h-4 w-4 text-primary" />
                          <span className="text-2xl font-bold font-data">
                            {formatTime(timeRemaining)}
                          </span>
                        </div>

                        <div className="space-y-2">
                          <p className="text-sm text-muted-foreground">Your Prediction</p>
                          <Badge
                            variant={gameSession.prediction === "UP" ? "default" : "destructive"}
                            className="text-lg px-4 py-2"
                          >
                            {gameSession.prediction === "UP" ? (
                              <><TrendingUp className="h-5 w-5 mr-2" /> UP ⬆</>
                            ) : (
                              <><TrendingDown className="h-5 w-5 mr-2" /> DOWN ⬇</>
                            )}
                          </Badge>
                        </div>

                        <div className="grid grid-cols-2 gap-4 mt-6 text-sm">
                          <div className="p-3 bg-muted/30 rounded-lg">
                            <p className="text-muted-foreground mb-1">Start Price</p>
                            <p className="font-bold font-data">
                              ${gameSession.startPrice.toFixed(2)}
                            </p>
                          </div>
                          <div className="p-3 bg-muted/30 rounded-lg">
                            <p className="text-muted-foreground mb-1">Bet Amount</p>
                            <p className="font-bold font-data">
                              {gameSession.betAmount} SUI
                            </p>
                          </div>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </main>
  );
}
