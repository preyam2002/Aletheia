"use client";

import { Shield, TrendingUp, Clock, Target } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";

interface OracleReputationProps {
  address: string;
  reputationScore?: number; // 0-100
  accuracy?: number; // 0-100
  totalResolutions?: number;
  calibrationScore?: number; // 0-100
  averageResponseTime?: number; // milliseconds
  compact?: boolean;
}

export function OracleReputationBadge({
  address,
  reputationScore = 50,
  accuracy = 0,
  totalResolutions = 0,
  calibrationScore = 100,
  averageResponseTime = 0,
  compact = false,
}: OracleReputationProps) {
  const getReputationColor = (score: number) => {
    if (score >= 80) return "text-green-500";
    if (score >= 60) return "text-yellow-500";
    return "text-red-500";
  };

  const getReputationLabel = (score: number) => {
    if (score >= 90) return "Excellent";
    if (score >= 80) return "Very Good";
    if (score >= 70) return "Good";
    if (score >= 60) return "Fair";
    if (score >= 50) return "Average";
    return "Poor";
  };

  if (compact) {
    return (
      <div className="flex items-center gap-2 text-sm">
        <Shield className={cn("h-4 w-4", getReputationColor(reputationScore))} />
        <span className="font-data font-medium">
          {reputationScore}/100
        </span>
        <span className="text-muted-foreground text-xs">
          ({totalResolutions} resolved)
        </span>
      </div>
    );
  }

  return (
    <Card className="glassmorphic">
      <CardContent className="p-4">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Shield className={cn("h-5 w-5", getReputationColor(reputationScore))} />
            <h3 className="text-sm font-semibold">Oracle Reputation</h3>
          </div>
          <div className="text-right">
            <div className={cn("text-2xl font-bold font-data", getReputationColor(reputationScore))}>
              {reputationScore}
            </div>
            <div className="text-xs text-muted-foreground">
              {getReputationLabel(reputationScore)}
            </div>
          </div>
        </div>

        <Progress value={reputationScore} className="h-2 mb-4" />

        <div className="grid grid-cols-2 gap-3 text-sm">
          {/* Accuracy */}
          <div className="space-y-1">
            <div className="flex items-center gap-1.5 text-muted-foreground">
              <Target className="h-3.5 w-3.5" />
              <span className="text-xs">Accuracy</span>
            </div>
            <div className="font-data font-semibold">{accuracy.toFixed(1)}%</div>
            <Progress value={accuracy} className="h-1" />
          </div>

          {/* Calibration */}
          <div className="space-y-1">
            <div className="flex items-center gap-1.5 text-muted-foreground">
              <TrendingUp className="h-3.5 w-3.5" />
              <span className="text-xs">Calibration</span>
            </div>
            <div className="font-data font-semibold">{calibrationScore.toFixed(1)}%</div>
            <Progress value={calibrationScore} className="h-1" />
          </div>

          {/* Total Resolutions */}
          <div className="space-y-1">
            <div className="text-xs text-muted-foreground">Total Markets</div>
            <div className="font-data font-semibold">{totalResolutions}</div>
          </div>

          {/* Avg Response Time */}
          <div className="space-y-1">
            <div className="flex items-center gap-1.5 text-muted-foreground">
              <Clock className="h-3.5 w-3.5" />
              <span className="text-xs">Avg Speed</span>
            </div>
            <div className="font-data font-semibold">
              {averageResponseTime > 0
                ? `${(averageResponseTime / 1000).toFixed(1)}s`
                : "N/A"}
            </div>
          </div>
        </div>

        <div className="mt-3 pt-3 border-t border-border">
          <div className="text-xs text-muted-foreground">
            Oracle: {address.substring(0, 8)}...{address.substring(address.length - 6)}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

/**
 * Multi-Oracle Consensus Display
 */
interface MultiOracleConsensusProps {
  oracleResults: {
    provider: string;
    outcome: boolean;
    confidence: number;
    weight: number;
  }[];
  consensusOutcome: boolean;
  consensusStrength: number;
}

export function MultiOracleConsensus({
  oracleResults,
  consensusOutcome,
  consensusStrength,
}: MultiOracleConsensusProps) {
  return (
    <Card className="glassmorphic">
      <CardContent className="p-4">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <Shield className="h-4 w-4 text-primary" />
            Multi-Oracle Consensus
          </h3>
          <div className={cn(
            "px-2 py-1 rounded text-xs font-semibold",
            consensusOutcome ? "bg-green-500/20 text-green-500" : "bg-red-500/20 text-red-500"
          )}>
            {consensusOutcome ? "TRUE" : "FALSE"}
          </div>
        </div>

        <div className="mb-3">
          <div className="flex justify-between text-xs text-muted-foreground mb-1">
            <span>Consensus Strength</span>
            <span>{(consensusStrength * 100).toFixed(1)}%</span>
          </div>
          <Progress value={consensusStrength * 100} className="h-2" />
        </div>

        <div className="space-y-2">
          {oracleResults.map((result, idx) => (
            <div key={idx} className="flex items-center justify-between text-sm">
              <div className="flex items-center gap-2">
                <div className={cn(
                  "w-2 h-2 rounded-full",
                  result.outcome === consensusOutcome ? "bg-green-500" : "bg-yellow-500"
                )}/>
                <span className="font-medium">{result.provider}</span>
                <span className="text-xs text-muted-foreground">
                  (weight: {result.weight.toFixed(2)})
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className={cn(
                  "text-xs font-data",
                  result.outcome ? "text-green-500" : "text-red-500"
                )}>
                  {result.outcome ? "TRUE" : "FALSE"}
                </span>
                <span className="text-xs text-muted-foreground font-data">
                  {(result.confidence * 100).toFixed(0)}%
                </span>
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
