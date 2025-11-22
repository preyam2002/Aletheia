"use client";

import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { CheckCircle, TrendingUp, TrendingDown } from "lucide-react";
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

const getProbabilityColor = (probability: number) => {
  if (probability >= 70) return "text-success border-success/50 bg-success/5";
  if (probability >= 40) return "text-warning border-warning/50 bg-warning/5";
  return "text-destructive border-destructive/50 bg-destructive/5";
};

const getProbabilityBg = (probability: number) => {
  if (probability >= 70) return "bg-success/10 hover:bg-success/20";
  if (probability >= 40) return "bg-warning/10 hover:bg-warning/20";
  return "bg-destructive/10 hover:bg-destructive/20";
};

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
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
        >
          <Card
            className={`text-center p-3 rounded-lg transition-all duration-300 ${
              isResolved && outcome === true
                ? "ring-2 ring-success bg-success/10"
                : getProbabilityBg(probabilityYes)
            } hover:scale-105 cursor-pointer`}
          >
            <div className="flex items-center justify-center gap-1 mb-1">
              <p className="text-xs font-semibold">YES</p>
              {probabilityYes >= 50 && <TrendingUp className="h-3 w-3 text-success" />}
            </div>
            <motion.p
              key={probabilityYes}
              initial={{ scale: 1.2, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.5, type: "spring" }}
              className={`text-2xl font-bold ${
                isResolved && outcome === true ? "text-success" : ""
              }`}
            >
              {probabilityYes.toFixed(1)}%
            </motion.p>
            <p className="text-xs text-muted-foreground mt-1">{qYes} shares</p>
            <Progress
              value={probabilityYes}
              className="mt-2 h-1.5 transition-all duration-500"
            />
            {isResolved && outcome === true && (
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ type: "spring", stiffness: 200 }}
              >
                <CheckCircle className="h-4 w-4 text-success mx-auto mt-1" />
              </motion.div>
            )}
          </Card>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.1 }}
        >
          <Card
            className={`text-center p-3 rounded-lg transition-all duration-300 ${
              isResolved && outcome === false
                ? "ring-2 ring-success bg-success/10"
                : getProbabilityBg(probabilityNo)
            } hover:scale-105 cursor-pointer`}
          >
            <div className="flex items-center justify-center gap-1 mb-1">
              <p className="text-xs font-semibold">NO</p>
              {probabilityNo >= 50 && <TrendingUp className="h-3 w-3 text-success" />}
            </div>
            <motion.p
              key={probabilityNo}
              initial={{ scale: 1.2, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.5, type: "spring" }}
              className={`text-2xl font-bold ${
                isResolved && outcome === false ? "text-success" : ""
              }`}
            >
              {probabilityNo.toFixed(1)}%
            </motion.p>
            <p className="text-xs text-muted-foreground mt-1">{qNo} shares</p>
            <Progress
              value={probabilityNo}
              className="mt-2 h-1.5 transition-all duration-500"
            />
            {isResolved && outcome === false && (
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ type: "spring", stiffness: 200 }}
              >
                <CheckCircle className="h-4 w-4 text-success mx-auto mt-1" />
              </motion.div>
            )}
          </Card>
        </motion.div>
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
        const probabilityPercent = probability / 100;

        return (
          <motion.div
            key={index}
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            whileHover={{ scale: 1.02, x: 4 }}
            transition={{
              delay: index * 0.05,
              type: "spring",
              stiffness: 200,
              damping: 20
            }}
            className={`p-3 rounded-lg border-2 transition-all duration-300 cursor-pointer ${
              isWinner
                ? "bg-success/15 border-success shadow-lg"
                : "bg-muted/30 border-border hover:border-foreground/50 hover:bg-muted/50"
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <motion.div
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  transition={{ delay: index * 0.05 + 0.2, type: "spring" }}
                  className={`w-3 h-3 rounded-full ${getOutcomeColor(index)} shadow-sm`}
                />
                <span
                  className={`text-sm font-medium transition-colors ${
                    isWinner ? "text-success font-bold" : ""
                  }`}
                >
                  {outcome}
                </span>
                {isWinner && (
                  <motion.div
                    initial={{ scale: 0, rotate: -180 }}
                    animate={{ scale: 1, rotate: 0 }}
                    transition={{ type: "spring", stiffness: 200 }}
                  >
                    <CheckCircle className="h-4 w-4 text-success" />
                  </motion.div>
                )}
              </div>
              <motion.span
                key={probability}
                initial={{ scale: 1.3, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ duration: 0.4 }}
                className={`text-sm font-data font-bold ${
                  isWinner ? "text-success" : ""
                }`}
              >
                {formatProbabilityUtil(probability)}
              </motion.span>
            </div>
            <div className="relative">
              <Progress
                value={probabilityPercent}
                className={`h-2 ${getOutcomeColor(index)} transition-all duration-500`}
              />
              {probabilityPercent >= 50 && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="absolute -top-1 left-0 w-full h-full overflow-hidden rounded-full"
                >
                  <div className="animate-shimmer h-full" />
                </motion.div>
              )}
            </div>
          </motion.div>
        );
      })}
    </div>
  );
}

