"use client";

import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  Calculator,
  TrendingUp,
  DollarSign,
  Trophy,
  Info,
  Zap,
  Target,
  Calendar,
} from "lucide-react";
import { motion } from "framer-motion";

interface RewardsCalculatorProps {
  currentBalance?: number;
}

export function RewardsCalculator({ currentBalance = 0 }: RewardsCalculatorProps) {
  const [liquidityAmount, setLiquidityAmount] = useState(1000);
  const [duration, setDuration] = useState(30); // days
  const [volume, setVolume] = useState(500);
  const [winRate, setWinRate] = useState(60);

  const calculateRewards = () => {
    // Base APR: 5%
    const baseAPR = 5;

    // Volume multiplier: 0.5% per 100 SUI in volume
    const volumeMultiplier = (volume / 100) * 0.5;

    // Win rate multiplier: up to 2% bonus for >70% win rate
    const winRateMultiplier = winRate > 70 ? ((winRate - 70) / 30) * 2 : 0;

    // Total APR
    const totalAPR = baseAPR + volumeMultiplier + winRateMultiplier;

    // Daily rate
    const dailyRate = totalAPR / 365 / 100;

    // Calculate earnings for the duration
    const estimatedEarnings = liquidityAmount * dailyRate * duration;

    // Projected balance
    const projectedBalance = currentBalance + estimatedEarnings;

    return {
      baseAPR,
      volumeMultiplier,
      winRateMultiplier,
      totalAPR,
      estimatedEarnings,
      projectedBalance,
      dailyEarnings: estimatedEarnings / duration,
    };
  };

  const rewards = calculateRewards();

  const milestones = [
    { amount: 1000, label: "Bronze Trader", bonus: "1% APR Boost", reached: liquidityAmount >= 1000 },
    { amount: 5000, label: "Silver Trader", bonus: "2% APR Boost", reached: liquidityAmount >= 5000 },
    { amount: 10000, label: "Gold Trader", bonus: "3% APR Boost", reached: liquidityAmount >= 10000 },
    { amount: 50000, label: "Platinum Trader", bonus: "5% APR Boost", reached: liquidityAmount >= 50000 },
  ];

  return (
    <Card className="glassmorphic border-green-500/20">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Calculator className="h-5 w-5 text-green-500" />
          Rewards Calculator
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          Estimate your potential earnings from providing liquidity
        </p>
      </CardHeader>

      <CardContent className="space-y-6">
        {/* Input Fields */}
        <div className="space-y-4">
          <div>
            <div className="flex items-center justify-between mb-2">
              <Label htmlFor="liquidity">Liquidity Amount (SUI)</Label>
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger>
                    <Info className="h-4 w-4 text-muted-foreground" />
                  </TooltipTrigger>
                  <TooltipContent>
                    <p>Amount of SUI to provide as liquidity</p>
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            </div>
            <Input
              id="liquidity"
              type="number"
              value={liquidityAmount}
              onChange={(e) => setLiquidityAmount(Number(e.target.value))}
              className="font-data"
            />
            <input
              type="range"
              min="100"
              max="100000"
              step="100"
              value={liquidityAmount}
              onChange={(e) => setLiquidityAmount(Number(e.target.value))}
              className="w-full mt-2"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <Label htmlFor="duration">Duration (Days)</Label>
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger>
                    <Info className="h-4 w-4 text-muted-foreground" />
                  </TooltipTrigger>
                  <TooltipContent>
                    <p>How long you plan to provide liquidity</p>
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            </div>
            <Input
              id="duration"
              type="number"
              value={duration}
              onChange={(e) => setDuration(Number(e.target.value))}
              className="font-data"
            />
            <input
              type="range"
              min="1"
              max="365"
              value={duration}
              onChange={(e) => setDuration(Number(e.target.value))}
              className="w-full mt-2"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <Label htmlFor="volume">Expected Trading Volume (SUI)</Label>
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger>
                    <Info className="h-4 w-4 text-muted-foreground" />
                  </TooltipTrigger>
                  <TooltipContent>
                    <p>Higher volume = higher rewards multiplier</p>
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            </div>
            <Input
              id="volume"
              type="number"
              value={volume}
              onChange={(e) => setVolume(Number(e.target.value))}
              className="font-data"
            />
            <input
              type="range"
              min="0"
              max="10000"
              step="50"
              value={volume}
              onChange={(e) => setVolume(Number(e.target.value))}
              className="w-full mt-2"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <Label htmlFor="winrate">Expected Win Rate (%)</Label>
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger>
                    <Info className="h-4 w-4 text-muted-foreground" />
                  </TooltipTrigger>
                  <TooltipContent>
                    <p>Win rate above 70% earns bonus rewards</p>
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            </div>
            <Input
              id="winrate"
              type="number"
              value={winRate}
              onChange={(e) => setWinRate(Number(e.target.value))}
              className="font-data"
              min="0"
              max="100"
            />
            <input
              type="range"
              min="0"
              max="100"
              value={winRate}
              onChange={(e) => setWinRate(Number(e.target.value))}
              className="w-full mt-2"
            />
          </div>
        </div>

        {/* Results */}
        <motion.div
          key={`${liquidityAmount}-${duration}-${volume}-${winRate}`}
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="space-y-4 p-4 bg-gradient-to-br from-green-500/10 to-blue-500/10 rounded-lg border border-green-500/20"
        >
          <h3 className="font-semibold flex items-center gap-2">
            <TrendingUp className="h-5 w-5 text-green-500" />
            Projected Earnings
          </h3>

          <div className="grid grid-cols-2 gap-3">
            <div className="p-3 bg-background/50 rounded-lg">
              <p className="text-xs text-muted-foreground mb-1">Total APR</p>
              <p className="text-2xl font-bold font-data text-green-500">
                {rewards.totalAPR.toFixed(2)}%
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                Base: {rewards.baseAPR}% + Bonuses
              </p>
            </div>

            <div className="p-3 bg-background/50 rounded-lg">
              <p className="text-xs text-muted-foreground mb-1">
                Estimated Earnings
              </p>
              <p className="text-2xl font-bold font-data">
                {rewards.estimatedEarnings.toFixed(2)}
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                SUI over {duration} days
              </p>
            </div>

            <div className="p-3 bg-background/50 rounded-lg">
              <p className="text-xs text-muted-foreground mb-1">Daily Earnings</p>
              <p className="text-xl font-bold font-data">
                {rewards.dailyEarnings.toFixed(4)}
              </p>
              <p className="text-xs text-muted-foreground mt-1">SUI per day</p>
            </div>

            <div className="p-3 bg-background/50 rounded-lg">
              <p className="text-xs text-muted-foreground mb-1">
                Projected Balance
              </p>
              <p className="text-xl font-bold font-data text-green-500">
                {rewards.projectedBalance.toFixed(2)}
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                Total SUI
              </p>
            </div>
          </div>

          {/* Multipliers Breakdown */}
          <div className="p-3 bg-background/30 rounded-lg">
            <p className="text-xs font-semibold mb-2">APR Breakdown:</p>
            <div className="space-y-1 text-xs">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Base APR</span>
                <span className="font-semibold">{rewards.baseAPR.toFixed(2)}%</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Volume Bonus</span>
                <span className="font-semibold text-green-500">
                  +{rewards.volumeMultiplier.toFixed(2)}%
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Win Rate Bonus</span>
                <span className="font-semibold text-green-500">
                  +{rewards.winRateMultiplier.toFixed(2)}%
                </span>
              </div>
              <div className="border-t border-muted pt-1 mt-1 flex justify-between font-bold">
                <span>Total APR</span>
                <span className="text-green-500">{rewards.totalAPR.toFixed(2)}%</span>
              </div>
            </div>
          </div>
        </motion.div>

        {/* Milestones */}
        <div>
          <h3 className="font-semibold mb-3 flex items-center gap-2">
            <Trophy className="h-5 w-5 text-yellow-500" />
            Liquidity Milestones
          </h3>
          <div className="space-y-2">
            {milestones.map((milestone, index) => (
              <div
                key={index}
                className={`flex items-center justify-between p-3 rounded-lg transition-all ${
                  milestone.reached
                    ? "bg-green-500/10 border border-green-500/30"
                    : "bg-muted/20 border border-transparent"
                }`}
              >
                <div className="flex items-center gap-3">
                  {milestone.reached ? (
                    <Zap className="h-4 w-4 text-green-500" />
                  ) : (
                    <Target className="h-4 w-4 text-muted-foreground" />
                  )}
                  <div>
                    <p className="font-semibold text-sm">{milestone.label}</p>
                    <p className="text-xs text-muted-foreground">
                      {milestone.amount.toLocaleString()} SUI
                    </p>
                  </div>
                </div>
                <Badge
                  variant={milestone.reached ? "default" : "outline"}
                  className={milestone.reached ? "bg-green-500" : ""}
                >
                  {milestone.bonus}
                </Badge>
              </div>
            ))}
          </div>
        </div>

        {/* Vesting Schedule Info */}
        <div className="p-4 bg-muted/20 rounded-lg border border-muted">
          <div className="flex items-start gap-2">
            <Calendar className="h-4 w-4 text-blue-500 mt-0.5" />
            <div className="flex-1">
              <p className="text-sm font-semibold mb-1">Vesting Schedule</p>
              <p className="text-xs text-muted-foreground">
                Rewards are distributed daily and vest over a 30-day period. You can claim
                vested rewards at any time. Early withdrawal may incur a penalty.
              </p>
            </div>
          </div>
        </div>

        {/* CTA */}
        <Button className="w-full gap-2" size="lg">
          <DollarSign className="h-4 w-4" />
          Start Earning Rewards
        </Button>
      </CardContent>
    </Card>
  );
}
