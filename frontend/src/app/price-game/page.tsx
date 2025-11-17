"use client";

import { useState, useEffect } from "react";
import { useCurrentAccount, useSignAndExecuteTransaction, useSuiClient } from "@mysten/dapp-kit";
import { Transaction } from "@mysten/sui/transactions";
import { motion, AnimatePresence } from "framer-motion";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TrendingUp, TrendingDown, Clock, DollarSign, Zap, Trophy, Info, AlertCircle, CheckCircle, Shield } from "lucide-react";
import { useToast } from "@/hooks/useToast";
import { PriceChart } from "@/components/PriceChart";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAdmin } from "@/contexts/AdminContext";

const PACKAGE_ID = process.env.NEXT_PUBLIC_PACKAGE_ID || "";
const TREASURY_ID = process.env.NEXT_PUBLIC_PRICE_GAME_TREASURY_ID || "";
const STATS_ID = process.env.NEXT_PUBLIC_PRICE_GAME_STATS_ID || "";

type Asset = "SUI" | "SOL" | "ETH";
type Prediction = "UP" | "DOWN";

interface GameSession {
  objectId: string;
  asset: Asset;
  startPrice: number;
  prediction: Prediction;
  betAmount: number;
  startTime: number;
  duration: number;
  isFinished: boolean;
  isClaimed: boolean;
  won?: boolean;
  endPrice?: number;
}

interface PriceData {
  timestamp: number;
  price: number;
}

export default function PriceGamePage() {
  const account = useCurrentAccount();
  const { mutate: signAndExecute } = useSignAndExecuteTransaction();
  const { showToast } = useToast();
  const suiClient = useSuiClient();
  const { isAdmin } = useAdmin();

  const [selectedAsset, setSelectedAsset] = useState<Asset>("SUI");
  const [betAmount, setBetAmount] = useState("0.1");
  const [gameSession, setGameSession] = useState<GameSession | null>(null);
  const [currentPrice, setCurrentPrice] = useState<number>(0);
  const [priceHistory, setPriceHistory] = useState<PriceData[]>([]);
  const [timeRemaining, setTimeRemaining] = useState<number>(0);
  const [totalWins, setTotalWins] = useState(0);
  const [totalLosses, setTotalLosses] = useState(0);
  const [treasuryBalance, setTreasuryBalance] = useState<number>(0);
  const [isProcessing, setIsProcessing] = useState(false);

  // Fetch real crypto prices (simplified - in production use a real oracle)
  useEffect(() => {
    const interval = setInterval(() => {
      const basePrices = { SUI: 3.5, SOL: 180, ETH: 3800 };
      const volatility = { SUI: 0.01, SOL: 0.015, ETH: 0.012 };

      const basePrice = basePrices[selectedAsset];
      const change = (Math.random() - 0.5) * 2 * volatility[selectedAsset];
      const newPrice = basePrice * (1 + change);

      setCurrentPrice(newPrice);

      setPriceHistory(prev => {
        const newHistory = [...prev, { timestamp: Date.now(), price: newPrice }];
        return newHistory.slice(-100);
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [selectedAsset]);

  // Load treasury balance if admin
  useEffect(() => {
    if (isAdmin && TREASURY_ID) {
      loadTreasuryBalance();
    }
  }, [isAdmin, TREASURY_ID]);

  // Load stats from blockchain
  useEffect(() => {
    if (STATS_ID) {
      loadStats();
    }
  }, [STATS_ID]);

  // Countdown timer
  useEffect(() => {
    if (!gameSession || gameSession.isFinished) return;

    const interval = setInterval(() => {
      const elapsed = Math.floor((Date.now() - gameSession.startTime) / 1000);
      const remaining = Math.floor(gameSession.duration / 1000) - elapsed;

      if (remaining <= 0) {
        setTimeRemaining(0);
        // Auto-resolve if admin
        if (isAdmin) {
          handleAutoResolve();
        }
      } else {
        setTimeRemaining(remaining);
      }
    }, 100);

    return () => clearInterval(interval);
  }, [gameSession, isAdmin]);

  const loadTreasuryBalance = async () => {
    try {
      const treasuryObj = await suiClient.getObject({
        id: TREASURY_ID,
        options: { showContent: true },
      });

      if (treasuryObj.data && 'content' in treasuryObj.data) {
        const content = treasuryObj.data.content as { fields: Record<string, any> };
        const balance = Number(content.fields.balance || 0);
        setTreasuryBalance(balance / 1_000_000_000);
      }
    } catch (error) {
      console.error("Error loading treasury balance:", error);
    }
  };

  const loadStats = async () => {
    try {
      const statsObj = await suiClient.getObject({
        id: STATS_ID,
        options: { showContent: true },
      });

      if (statsObj.data && 'content' in statsObj.data) {
        const content = statsObj.data.content as { fields: Record<string, any> };
        setTotalWins(Number(content.fields.total_wins || 0));
        setTotalLosses(Number(content.fields.total_losses || 0));
      }
    } catch (error) {
      console.error("Error loading stats:", error);
    }
  };

  const startGame = async (prediction: Prediction) => {
    if (!account) {
      showToast("Please connect your wallet", "error");
      return;
    }

    const betAmountNum = parseFloat(betAmount);
    if (!betAmount || betAmountNum < 0.1) {
      showToast("Minimum bet is 0.1 SUI", "error");
      return;
    }

    setIsProcessing(true);

    try {
      const tx = new Transaction();

      // Convert bet to MIST (1 SUI = 1,000,000,000 MIST)
      const betInMist = Math.floor(betAmountNum * 1_000_000_000);

      // Split coin for bet
      const [betCoin] = tx.splitCoins(tx.gas, [betInMist]);

      // Start game on-chain
      const startPriceInCents = Math.floor(currentPrice * 100);

      tx.moveCall({
        target: `${PACKAGE_ID}::price_game::start_game`,
        arguments: [
          tx.object(TREASURY_ID),
          tx.object(STATS_ID),
          tx.pure.string(selectedAsset),
          tx.pure.bool(prediction === "UP"),
          tx.pure.u64(startPriceInCents),
          betCoin,
        ],
      });

      signAndExecute(
        { transaction: tx },
        {
          onSuccess: async (result: any) => {
            showToast(`Game started! Predicting ${prediction} for ${selectedAsset}`, "success");

            // Find the created GameSession object
            const created = result.effects?.created;
            if (created && created.length > 0) {
              const sessionId = created[0].reference.objectId;

              const session: GameSession = {
                objectId: sessionId,
                asset: selectedAsset,
                startPrice: currentPrice,
                prediction,
                betAmount: betAmountNum,
                startTime: Date.now(),
                duration: 30000, // 30 seconds
                isFinished: false,
                isClaimed: false,
              };

              setGameSession(session);
              setTimeRemaining(30);
            }

            setIsProcessing(false);
          },
          onError: (error) => {
            console.error("Error starting game:", error);
            showToast("Failed to start game: " + error.message, "error");
            setIsProcessing(false);
          },
        }
      );
    } catch (error: any) {
      showToast("Failed to start game: " + error.message, "error");
      setIsProcessing(false);
    }
  };

  const handleAutoResolve = async () => {
    if (!gameSession || gameSession.isFinished || !isAdmin) return;

    setIsProcessing(true);

    try {
      const tx = new Transaction();
      const endPriceInCents = Math.floor(currentPrice * 100);

      // Resolve game
      tx.moveCall({
        target: `${PACKAGE_ID}::price_game::resolve_and_claim`,
        arguments: [
          tx.object(gameSession.objectId),
          tx.object(TREASURY_ID),
          tx.object(STATS_ID),
          tx.pure.u64(endPriceInCents),
          tx.object(process.env.NEXT_PUBLIC_GAME_ADMIN_CAP_ID || ""), // Admin cap
        ],
      });

      signAndExecute(
        { transaction: tx },
        {
          onSuccess: () => {
            const priceWentUp = currentPrice > gameSession.startPrice;
            const won = (gameSession.prediction === "UP") === priceWentUp;

            setGameSession({
              ...gameSession,
              isFinished: true,
              isClaimed: true,
              won,
              endPrice: currentPrice,
            });

            if (won) {
              showToast(`You won ${(gameSession.betAmount * 1.95).toFixed(2)} SUI!`, "success");
            } else {
              showToast(`You lost ${gameSession.betAmount} SUI. Try again!`, "error");
            }

            setIsProcessing(false);
            loadStats();
            loadTreasuryBalance();
          },
          onError: (error) => {
            console.error("Error resolving game:", error);
            showToast("Failed to resolve game: " + error.message, "error");
            setIsProcessing(false);
          },
        }
      );
    } catch (error: any) {
      showToast("Failed to resolve game: " + error.message, "error");
      setIsProcessing(false);
    }
  };

  const formatTime = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const priceChangePercent = gameSession
    ? ((currentPrice - gameSession.startPrice) / gameSession.startPrice) * 100
    : 0;

  const winRate = totalWins + totalLosses > 0
    ? (totalWins / (totalWins + totalLosses)) * 100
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
            Predict if crypto prices will go UP or DOWN in 30 seconds! Powered by blockchain.
          </p>

          {/* Admin Info */}
          {isAdmin && (
            <Alert className="mt-4 border-primary/30 bg-primary/5">
              <Shield className="h-4 w-4" />
              <AlertDescription>
                <strong>Admin Mode:</strong> Treasury Balance: {treasuryBalance.toFixed(2)} SUI
                {treasuryBalance < 10 && (
                  <span className="text-yellow-500 ml-2">⚠️ Low balance - please fund treasury</span>
                )}
              </AlertDescription>
            </Alert>
          )}
        </motion.div>

        <div className="grid lg:grid-cols-3 gap-6">
          {/* Left Column - Stats */}
          <div className="space-y-4">
            {/* Stats Card */}
            <Card className="glassmorphic border-primary/20 shadow-lg">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Trophy className="h-5 w-5 text-yellow-500 animate-pulse" />
                  Platform Stats
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex justify-between items-center">
                  <span className="text-sm text-muted-foreground">Total Wins</span>
                  <span className="text-lg font-bold text-green-500">{totalWins}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-sm text-muted-foreground">Total Losses</span>
                  <span className="text-lg font-bold text-red-500">{totalLosses}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-sm text-muted-foreground">Win Rate</span>
                  <span className="text-lg font-bold font-data">
                    {winRate.toFixed(1)}%
                  </span>
                </div>
                <div className="flex justify-between items-center pt-2 border-t border-border">
                  <span className="text-sm text-muted-foreground">Total Games</span>
                  <Badge variant="outline">
                    {totalWins + totalLosses}
                  </Badge>
                </div>
              </CardContent>
            </Card>

            {/* How to Play */}
            <Card className="glassmorphic border-primary/20 shadow-lg">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Info className="h-4 w-4 text-primary" />
                  How to Play
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs space-y-2 text-muted-foreground">
                <p>1. Choose SUI, SOL, or ETH</p>
                <p>2. Enter your bet amount (min 0.1 SUI)</p>
                <p>3. Predict UP ⬆ or DOWN ⬇</p>
                <p>4. Wait 30 seconds for resolution</p>
                <p>5. Win 1.95x if correct!</p>

                <Alert className="mt-3 border-green-500/30 bg-green-500/5">
                  <CheckCircle className="h-3 w-3 text-green-500" />
                  <AlertDescription className="text-xs">
                    <strong>Blockchain-secured:</strong> All bets and payouts are recorded on-chain. Winnings are paid from admin treasury automatically!
                  </AlertDescription>
                </Alert>
              </CardContent>
            </Card>
          </div>

          {/* Center Column - Chart & Game */}
          <div className="lg:col-span-2 space-y-4">
            {/* Asset Selection */}
            <Card className="glassmorphic border-primary/20 shadow-lg">
              <CardContent className="p-4">
                <Tabs value={selectedAsset} onValueChange={(v) => setSelectedAsset(v as Asset)}>
                  <TabsList className="grid w-full grid-cols-3">
                    <TabsTrigger value="SUI" disabled={!!gameSession && !gameSession.isFinished}>
                      <div className="flex items-center gap-2">
                        <span className="text-lg">◎</span>
                        SUI
                      </div>
                    </TabsTrigger>
                    <TabsTrigger value="SOL" disabled={!!gameSession && !gameSession.isFinished}>
                      <div className="flex items-center gap-2">
                        <span className="text-lg">◎</span>
                        SOL
                      </div>
                    </TabsTrigger>
                    <TabsTrigger value="ETH" disabled={!!gameSession && !gameSession.isFinished}>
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
            <Card className="glassmorphic border-primary/20 shadow-lg">
              <CardContent className="p-6">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <p className="text-sm text-muted-foreground mb-1">Current Price</p>
                    <p className="text-3xl font-bold font-data">
                      ${currentPrice.toFixed(2)}
                    </p>
                  </div>
                  {gameSession && !gameSession.isFinished && (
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
            <Card className="glassmorphic border-primary/20 shadow-lg">
              <CardContent className="p-6">
                <AnimatePresence mode="wait">
                  {!gameSession || gameSession.isFinished ? (
                    <motion.div
                      key="setup"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="space-y-4"
                    >
                      {gameSession?.isFinished && (
                        <Alert className={gameSession.won ? "border-green-500/30 bg-green-500/5" : "border-red-500/30 bg-red-500/5"}>
                          {gameSession.won ? (
                            <><CheckCircle className="h-4 w-4 text-green-500" />
                            <AlertDescription>
                              <strong>You won!</strong> {(gameSession.betAmount * 1.95).toFixed(2)} SUI has been sent to your wallet.
                            </AlertDescription></>
                          ) : (
                            <><AlertCircle className="h-4 w-4 text-red-500" />
                            <AlertDescription>
                              <strong>You lost.</strong> Better luck next time!
                            </AlertDescription></>
                          )}
                        </Alert>
                      )}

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
                          disabled={isProcessing}
                        />
                        <p className="text-xs text-muted-foreground">
                          Potential win: {(parseFloat(betAmount || "0") * 1.95).toFixed(2)} SUI (1.95x)
                        </p>
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                        <Button
                          onClick={() => startGame("UP")}
                          size="lg"
                          className="bg-green-500 hover:bg-green-600 text-white"
                          disabled={!account || isProcessing}
                        >
                          <TrendingUp className="h-5 w-5 mr-2" />
                          {isProcessing ? "Starting..." : "Predict UP"}
                        </Button>
                        <Button
                          onClick={() => startGame("DOWN")}
                          size="lg"
                          className="bg-red-500 hover:bg-red-600 text-white"
                          disabled={!account || isProcessing}
                        >
                          <TrendingDown className="h-5 w-5 mr-2" />
                          {isProcessing ? "Starting..." : "Predict DOWN"}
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

                        {isAdmin && timeRemaining === 0 && (
                          <Button
                            onClick={handleAutoResolve}
                            className="mt-4"
                            disabled={isProcessing}
                          >
                            {isProcessing ? "Resolving..." : "Resolve Game (Admin)"}
                          </Button>
                        )}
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
