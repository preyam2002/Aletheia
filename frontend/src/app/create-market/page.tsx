"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { AlertCircle, TrendingUp, Target, Binary, Sparkles } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { LMSRCreateMarketForm } from "@/components/LMSRCreateMarketForm";
import { MultiOutcomeMarketForm } from "@/components/MultiOutcomeMarketForm";
import { PricePredictionMarketForm } from "@/components/PricePredictionMarketForm";
import { YieldingMarketForm } from "@/components/YieldingMarketForm";

export default function CreateMarketPage() {
  const [activeTab, setActiveTab] = useState("binary");

  return (
    <main className="min-h-screen p-4 md:p-8 lg:ml-64 pb-20 lg:pb-8">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-8"
        >
          <div className="flex items-center gap-3 mb-2">
            <Target className="h-8 w-8 text-primary" />
            <h1 className="text-4xl font-bold gradient-text-animated">
              Create New Market
            </h1>
          </div>
          <p className="text-lg text-muted-foreground">
            Choose a market type and set up your prediction market
          </p>
        </motion.div>

        {/* Info Alert */}
        <Alert className="mb-6">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>
            <strong>Market Types:</strong> Binary markets are for YES/NO questions. Multi-outcome markets
            support 2-10 possible outcomes. Price prediction markets forecast cryptocurrency prices.
            Yielding markets earn 5% APR on all bets. Multi-outcome, price prediction, and yielding markets
            may require admin permissions.
          </AlertDescription>
        </Alert>

        {/* Market Type Tabs */}
        <Card className="glassmorphic">
          <CardContent className="p-6">
            <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
              <TabsList className="grid w-full grid-cols-2 md:grid-cols-4 h-auto p-1 bg-muted/50">
                <TabsTrigger
                  value="binary"
                  className="flex flex-col items-center gap-2 py-3 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
                >
                  <Binary className="h-5 w-5" />
                  <div className="text-center">
                    <div className="font-semibold">Binary Market</div>
                    <div className="text-xs opacity-80">YES/NO questions</div>
                  </div>
                </TabsTrigger>

                <TabsTrigger
                  value="multi-outcome"
                  className="flex flex-col items-center gap-2 py-3 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
                >
                  <Target className="h-5 w-5" />
                  <div className="text-center">
                    <div className="font-semibold flex items-center gap-1 justify-center">
                      Multi-Outcome
                      <Badge variant="secondary" className="text-[10px] px-1 py-0">Admin</Badge>
                    </div>
                    <div className="text-xs opacity-80">2-10 outcomes</div>
                  </div>
                </TabsTrigger>

                <TabsTrigger
                  value="price-prediction"
                  className="flex flex-col items-center gap-2 py-3 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
                >
                  <TrendingUp className="h-5 w-5" />
                  <div className="text-center">
                    <div className="font-semibold flex items-center gap-1 justify-center">
                      Price Prediction
                      <Badge variant="secondary" className="text-[10px] px-1 py-0">Admin</Badge>
                    </div>
                    <div className="text-xs opacity-80">Crypto prices</div>
                  </div>
                </TabsTrigger>

                <TabsTrigger
                  value="yielding"
                  className="flex flex-col items-center gap-2 py-3 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
                >
                  <Sparkles className="h-5 w-5" />
                  <div className="text-center">
                    <div className="font-semibold flex items-center gap-1 justify-center">
                      Yielding Market
                      <Badge className="text-[10px] px-1 py-0 bg-gradient-to-r from-yellow-500 to-orange-500">5% APR</Badge>
                    </div>
                    <div className="text-xs opacity-80">Earn yield on bets</div>
                  </div>
                </TabsTrigger>
              </TabsList>

              {/* Binary Market (LMSR) */}
              <TabsContent value="binary" className="space-y-4">
                <div className="mb-4">
                  <h3 className="text-lg font-semibold mb-2">Binary Prediction Market</h3>
                  <p className="text-sm text-muted-foreground">
                    Create a market with two outcomes: YES or NO. Perfect for predictions
                    with a clear binary outcome like "Will Bitcoin reach $100k by end of 2025?"
                  </p>
                </div>
                <LMSRCreateMarketForm />
              </TabsContent>

              {/* Multi-Outcome Market */}
              <TabsContent value="multi-outcome" className="space-y-4">
                <div className="mb-4">
                  <h3 className="text-lg font-semibold mb-2 flex items-center gap-2">
                    Multi-Outcome Market
                    <Badge variant="outline">Requires Admin</Badge>
                  </h3>
                  <p className="text-sm text-muted-foreground">
                    Create a market with 2-10 possible outcomes. Ideal for questions like
                    "Which team will win the championship?" or "What will be the winner of the election?"
                  </p>
                </div>
                <MultiOutcomeMarketForm />
              </TabsContent>

              {/* Price Prediction Market */}
              <TabsContent value="price-prediction" className="space-y-4">
                <div className="mb-4">
                  <h3 className="text-lg font-semibold mb-2 flex items-center gap-2">
                    Price Prediction Market
                    <Badge variant="outline">Requires Admin</Badge>
                  </h3>
                  <p className="text-sm text-muted-foreground">
                    Create a market predicting cryptocurrency prices (BTC, ETH, SUI, SOL)
                    at specific timeframes (1H, 12H, 24H, 1W, 1M). Automatically generates
                    price ranges based on the current price.
                  </p>
                </div>
                <PricePredictionMarketForm />
              </TabsContent>

              {/* Yielding Market */}
              <TabsContent value="yielding" className="space-y-4">
                <div className="mb-4">
                  <h3 className="text-lg font-semibold mb-2 flex items-center gap-2">
                    Yielding Market
                    <Badge className="bg-gradient-to-r from-yellow-500 to-orange-500 text-white">
                      5% APR
                    </Badge>
                  </h3>
                  <p className="text-sm text-muted-foreground">
                    Create a long-term prediction market where all bets automatically earn 5% APR.
                    Winners receive market winnings plus yield, while losers get yield as a consolation prize.
                    Perfect for predictions spanning weeks or months. Minimum 7 days duration required.
                  </p>
                </div>
                <YieldingMarketForm />
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>

        {/* Additional Info */}
        <div className="mt-6 grid md:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card className="glassmorphic">
            <CardContent className="p-4">
              <h4 className="font-semibold mb-2 flex items-center gap-2">
                <Binary className="h-4 w-4 text-primary" />
                LMSR Pricing
              </h4>
              <p className="text-xs text-muted-foreground">
                All markets use Logarithmic Market Scoring Rule (LMSR) for automated
                market making with bounded loss and dynamic pricing.
              </p>
            </CardContent>
          </Card>

          <Card className="glassmorphic">
            <CardContent className="p-4">
              <h4 className="font-semibold mb-2 flex items-center gap-2">
                <Target className="h-4 w-4 text-accent" />
                AI Oracle Resolution
              </h4>
              <p className="text-xs text-muted-foreground">
                Markets are resolved automatically by AI oracles (GPT-4) analyzing
                evidence and cryptographic proofs stored on Walrus.
              </p>
            </CardContent>
          </Card>

          <Card className="glassmorphic">
            <CardContent className="p-4">
              <h4 className="font-semibold mb-2 flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-green-500" />
                Fair & Transparent
              </h4>
              <p className="text-xs text-muted-foreground">
                All market data, evidence, and oracle resolutions are stored on-chain
                for full transparency and verifiability.
              </p>
            </CardContent>
          </Card>

          <Card className="glassmorphic bg-gradient-to-br from-yellow-500/5 to-orange-500/5 border-yellow-500/20">
            <CardContent className="p-4">
              <h4 className="font-semibold mb-2 flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-yellow-500" />
                Yield Earning
              </h4>
              <p className="text-xs text-muted-foreground">
                Yielding markets automatically deposit all bets into a yield vault,
                earning 5% APR. Even losers get consolation yield!
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </main>
  );
}
