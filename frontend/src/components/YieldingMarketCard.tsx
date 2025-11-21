"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Clock, TrendingUp, Sparkles, DollarSign } from "lucide-react";
import { motion } from "framer-motion";
import Link from "next/link";

interface YieldingMarketCardProps {
  market: {
    marketId: string;
    statement: string;
    closeTime: number;
    isResolved: boolean;
    outcome?: boolean;
    probabilityYes: number; // 0-10000
    duration: number; // in days
    estimatedYield: number; // APR %
  };
}

export function YieldingMarketCard({ market }: YieldingMarketCardProps) {
  const isOpen = Date.now() < market.closeTime;
  const timeRemaining = market.closeTime - Date.now();

  const formatTime = (ms: number): string => {
    if (ms <= 0) return "Closed";
    const days = Math.floor(ms / (24 * 60 * 60 * 1000));
    const hours = Math.floor((ms % (24 * 60 * 60 * 1000)) / (60 * 60 * 1000));

    if (days > 0) return `${days}d ${hours}h`;
    return `${hours}h`;
  };

  const calculatePotentialYield = (bet: number): number => {
    // Calculate yield for betting period
    const timeInYears = market.duration / 365;
    return bet * (market.estimatedYield / 100) * timeInYears;
  };

  const exampleBet = 100; // 100 SUI
  const exampleYield = calculatePotentialYield(exampleBet);

  return (
    <Link href={`/market/${market.marketId}`} className="h-full">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        whileHover={{ scale: 1.02, y: -4 }}
        transition={{ duration: 0.2 }}
        className="h-full"
      >
        <Card className="glassmorphic hover:border-primary/50 transition-all cursor-pointer relative overflow-hidden h-full flex flex-col !bg-background/60">
          {/* Yield Indicator Badge */}
          <div className="absolute top-3 right-3">
            <Badge className="bg-gradient-to-r from-yellow-500 to-orange-500 text-white flex items-center gap-1">
              <Sparkles className="h-3 w-3" />
              +{market.estimatedYield}% APR
            </Badge>
          </div>

          <CardHeader className="pb-3">
            <div className="flex items-start justify-between gap-3 pr-24">
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-2">
                  <Badge variant="secondary" className="text-xs">
                    {market.duration} days
                  </Badge>
                  {market.isResolved ? (
                    <Badge variant="default">Resolved</Badge>
                  ) : isOpen ? (
                    <Badge variant="secondary">Open</Badge>
                  ) : (
                    <Badge variant="destructive">Closed</Badge>
                  )}
                </div>
                <CardTitle className="text-lg leading-tight">
                  {market.statement}
                </CardTitle>
              </div>
            </div>
          </CardHeader>

          <CardContent className="space-y-4 flex-1 flex flex-col">
            {/* Probability Bar */}
            <div className="space-y-2">
              <div className="flex justify-between items-center text-sm">
                <span className="text-green-500 font-semibold">YES</span>
                <span className="text-red-500 font-semibold">NO</span>
              </div>
              <div className="relative h-8 bg-muted/30 rounded-full overflow-hidden">
                <motion.div
                  className="absolute inset-y-0 left-0 bg-gradient-to-r from-green-500 to-green-600"
                  initial={{ width: 0 }}
                  animate={{ width: `${market.probabilityYes / 100}%` }}
                  transition={{ duration: 0.5, ease: "easeOut" }}
                />
                <motion.div
                  className="absolute inset-y-0 right-0 bg-gradient-to-l from-red-500 to-red-600"
                  initial={{ width: 0 }}
                  animate={{ width: `${(10000 - market.probabilityYes) / 100}%` }}
                  transition={{ duration: 0.5, ease: "easeOut" }}
                />
                <div className="absolute inset-0 flex items-center justify-between px-4 text-white text-xs font-bold">
                  <span>{(market.probabilityYes / 100).toFixed(1)}%</span>
                  <span>{((10000 - market.probabilityYes) / 100).toFixed(1)}%</span>
                </div>
              </div>
            </div>

            {/* Yield Info */}
            <div className="p-3 bg-gradient-to-r from-yellow-500/10 to-orange-500/10 rounded-lg border border-yellow-500/20">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-yellow-500" />
                  <span className="text-sm font-semibold">Yield Bonus</span>
                </div>
                <Badge variant="outline" className="text-xs">
                  {market.duration} days
                </Badge>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <p className="text-muted-foreground mb-1">Example: 100 SUI</p>
                  <div className="flex items-baseline gap-1">
                    <span className="text-base font-bold text-yellow-500">
                      +{exampleYield.toFixed(2)}
                    </span>
                    <span className="text-muted-foreground">SUI yield</span>
                  </div>
                </div>
                <div>
                  <p className="text-muted-foreground mb-1">Winner gets:</p>
                  <div className="text-xs">
                    <div className="text-green-500">✓ Market winnings</div>
                    <div className="text-yellow-500">+ Yield earned</div>
                  </div>
                </div>
              </div>
            </div>

            {/* Loser Consolation */}
            <div className="flex items-center gap-2 p-2 bg-muted/30 rounded text-xs">
              <DollarSign className="h-3 w-3 text-yellow-500" />
              <span className="text-muted-foreground">
                <strong>Losers get:</strong> Yield as consolation prize!
              </span>
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between pt-2 border-t border-border/50">
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Clock className="h-3.5 w-3.5" />
                {market.isResolved
                  ? "Resolved"
                  : isOpen
                  ? `${formatTime(timeRemaining)} left`
                  : "Voting closed"}
              </div>
              <div className="flex items-center gap-1 text-xs">
                <TrendingUp className="h-3 w-3 text-primary" />
                <span className="text-muted-foreground">Long-term bet</span>
              </div>
            </div>
          </CardContent>
        </Card>
      </motion.div>
    </Link>
  );
}
