"use client";

import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { CheckCircle } from "lucide-react";
import { motion } from "framer-motion";
import { formatProbability as formatProbabilityUtil, getOutcomeColor } from "@/lib/marketUtils";

interface BinaryProbabilityDisplayProps {
  probabilityYes: number; // 0-100
  probabilityNo: number; // 0-100
  qYes: number;
  qNo: number;
  isResolved?: boolean;
  outcome?: boolean; // true = YES won
  className?: string;
}

export function BinaryProbabilityDisplay({
  probabilityYes,
  probabilityNo,
  qYes,
  qNo,
  isResolved = false,
  outcome,
  className = "",
}: BinaryProbabilityDisplayProps) {
  return (
    <div className={`mb-4 ${className}`}>
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-2 gap-2">
        <span className="text-xs sm:text-sm text-muted-foreground">
          Current Probabilities
        </span>
      </div>

      <div className="grid grid-cols-2 gap-3 mb-3">
        <Card
          className={`text-center p-3 bg-gray-800/50 border-gray-700/50 rounded-lg ${
            isResolved && outcome === true ? "ring-2 ring-primary" : ""
          }`}
        >
          <p className="text-xs text-foreground mb-1">YES</p>
          <p className="text-2xl font-bold">{probabilityYes.toFixed(1)}%</p>
          <p className="text-xs text-muted-foreground mt-1">{qYes} shares</p>
          <Progress value={probabilityYes} className="mt-2 h-1" />
          {isResolved && outcome === true && (
            <CheckCircle className="h-4 w-4 text-primary mx-auto mt-1" />
          )}
        </Card>

        <Card
          className={`text-center p-3 bg-gray-800/50 border-gray-700/50 rounded-lg ${
            isResolved && outcome === false ? "ring-2 ring-primary" : ""
          }`}
        >
          <p className="text-xs text-foreground mb-1">NO</p>
          <p className="text-2xl font-bold">{probabilityNo.toFixed(1)}%</p>
          <p className="text-xs text-muted-foreground mt-1">{qNo} shares</p>
          <Progress value={probabilityNo} className="mt-2 h-1" />
          {isResolved && outcome === false && (
            <CheckCircle className="h-4 w-4 text-primary mx-auto mt-1" />
          )}
        </Card>
      </div>
    </div>
  );
}

interface MultiOutcomeProbabilityDisplayProps {
  outcomes: string[];
  probabilities: number[]; // 0-10000 (basis points)
  isResolved?: boolean;
  winningOutcomeIndex?: number;
  className?: string;
}

export function MultiOutcomeProbabilityDisplay({
  outcomes,
  probabilities,
  isResolved = false,
  winningOutcomeIndex,
  className = "",
}: MultiOutcomeProbabilityDisplayProps) {

  return (
    <div className={`space-y-2 ${className}`}>
      {outcomes.map((outcome, index) => {
        const probability = probabilities[index] || 0;
        const isWinner = isResolved && winningOutcomeIndex === index;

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
                  className={`w-2 h-2 rounded-full ${getOutcomeColor(index)}`}
                />
                <span
                  className={`text-sm font-medium ${
                    isWinner ? "text-primary font-semibold" : ""
                  }`}
                >
                  {outcome}
                </span>
                {isWinner && <CheckCircle className="h-4 w-4 text-primary" />}
              </div>
              <span className="text-sm font-data font-semibold">
                {formatProbabilityUtil(probability)}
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
  );
}

