"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Clock, CheckCircle, Target } from "lucide-react";
import { motion } from "framer-motion";
import Link from "next/link";

interface MultiOutcomeMarketCardProps {
  market: {
    marketId: string;
    statement: string;
    creator: string;
    closeTime: number;
    outcomes: string[];
    outcomeCount: number;
    isResolved: boolean;
    winningOutcomeIndex?: number;
    marketType: string;
  };
  probabilities?: number[]; // Probabilities for each outcome (0-10000)
}

export function MultiOutcomeMarketCard({
  market,
  probabilities,
}: MultiOutcomeMarketCardProps) {
  const isOpen = Date.now() < market.closeTime;
  const timeRemaining = market.closeTime - Date.now();

  const formatTime = (ms: number): string => {
    if (ms <= 0) return "Closed";
    const days = Math.floor(ms / (24 * 60 * 60 * 1000));
    const hours = Math.floor((ms % (24 * 60 * 60 * 1000)) / (60 * 60 * 1000));
    const minutes = Math.floor((ms % (60 * 60 * 1000)) / (60 * 1000));

    if (days > 0) return `${days}d ${hours}h`;
    if (hours > 0) return `${hours}h ${minutes}m`;
    return `${minutes}m`;
  };

  const formatProbability = (prob: number): string => {
    return `${(prob / 100).toFixed(1)}%`;
  };

  // Generate colors for outcomes
  const getOutcomeColor = (index: number): string => {
    const colors = [
      "bg-blue-500",
      "bg-green-500",
      "bg-purple-500",
      "bg-orange-500",
      "bg-pink-500",
      "bg-yellow-500",
      "bg-red-500",
      "bg-cyan-500",
      "bg-indigo-500",
      "bg-teal-500",
    ];
    return colors[index % colors.length];
  };

  return (
    <Link href={`/market/${market.marketId}`} className="h-full">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        whileHover={{ scale: 1.02, y: -4 }}
        transition={{ duration: 0.2 }}
        className="h-full"
      >
        <Card className="glassmorphic hover:border-primary/50 transition-all cursor-pointer h-full flex flex-col !bg-background/60">
          <CardHeader className="pb-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-2">
                  <Target className="h-4 w-4 text-primary" />
                  <Badge variant="outline" className="text-xs">
                    {market.outcomeCount} Outcomes
                  </Badge>
                  {market.isResolved ? (
                    <Badge variant="default" className="flex items-center gap-1">
                      <CheckCircle className="h-3 w-3" />
                      Resolved
                    </Badge>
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

          <CardContent className="space-y-3 flex-1 flex flex-col">
            {/* Outcomes List */}
            <div className="space-y-2">
              {market.outcomes.map((outcome, index) => {
                const probability = probabilities?.[index] || 0;
                const isWinner =
                  market.isResolved && market.winningOutcomeIndex === index;

                return (
                  <motion.div
                    key={index}
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: index * 0.05 }}
                    className={`p-2 rounded-lg border ${
                      isWinner
                        ? "bg-primary/10 border-primary"
                        : "bg-muted/30 border-border"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <div className="flex items-center gap-2">
                        <div
                          className={`w-2 h-2 rounded-full ${getOutcomeColor(
                            index
                          )}`}
                        />
                        <span
                          className={`text-sm font-medium ${
                            isWinner ? "text-primary font-semibold" : ""
                          }`}
                        >
                          {outcome}
                        </span>
                        {isWinner && (
                          <CheckCircle className="h-4 w-4 text-primary" />
                        )}
                      </div>
                      <span className="text-sm font-data font-semibold">
                        {formatProbability(probability)}
                      </span>
                    </div>
                    <Progress
                      value={probability / 100}
                      className={`h-1.5 ${getOutcomeColor(index)}`}
                    />
                  </motion.div>
                );
              })}
            </div>

            {/* Footer Info */}
            <div className="flex items-center justify-between pt-2 border-t border-border/50">
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Clock className="h-3.5 w-3.5" />
                {market.isResolved
                  ? "Resolved"
                  : isOpen
                  ? `${formatTime(timeRemaining)} left`
                  : "Voting closed"}
              </div>
              <div className="text-xs text-muted-foreground">
                by {market.creator.slice(0, 6)}...{market.creator.slice(-4)}
              </div>
            </div>
          </CardContent>
        </Card>
      </motion.div>
    </Link>
  );
}
