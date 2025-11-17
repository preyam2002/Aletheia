"use client";

import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Spinner } from "@/components/ui/spinner";
import {
  Sparkles,
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  Lightbulb,
  RefreshCw,
  Target,
  BarChart3,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useToast } from "@/hooks/use-toast";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001";

interface MarketAdvice {
  sentiment: "bullish" | "bearish" | "neutral";
  confidence: number; // 0-100
  trend: "upward" | "downward" | "stable";
  riskLevel: "low" | "medium" | "high";
  insights: string[];
  recommendation: string;
  keyFactors: string[];
  predictedOutcome: "yes" | "no" | "uncertain";
  suggestedAction: "buy_yes" | "buy_no" | "wait" | "sell";
}

interface AIMarketAdviceProps {
  marketId: string;
  statement: string;
  category?: string;
  currentProbability?: number;
}

export function AIMarketAdvice({
  marketId,
  statement,
  category,
  currentProbability,
}: AIMarketAdviceProps) {
  const [advice, setAdvice] = useState<MarketAdvice | null>(null);
  const [loading, setLoading] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    loadAdvice();
  }, [marketId]);

  const loadAdvice = async () => {
    setLoading(true);
    try {
      const res = await fetch(
        `${API_URL}/api/ai/market-advice/${marketId}?` +
          new URLSearchParams({
            statement,
            category: category || "general",
            probability: currentProbability?.toString() || "5000",
          })
      );

      if (res.ok) {
        const data = await res.json();
        setAdvice(data);
      } else {
        toast({
          title: "Error",
          description: "Failed to load AI advice",
          variant: "destructive",
        });
      }
    } catch (error) {
      console.error("Error loading AI advice:", error);
      toast({
        title: "Error",
        description: "Failed to load AI advice",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const getSentimentColor = (sentiment: string) => {
    switch (sentiment) {
      case "bullish":
        return "text-green-500 border-green-500";
      case "bearish":
        return "text-red-500 border-red-500";
      default:
        return "text-yellow-500 border-yellow-500";
    }
  };

  const getRiskColor = (risk: string) => {
    switch (risk) {
      case "low":
        return "text-green-500 border-green-500";
      case "medium":
        return "text-yellow-500 border-yellow-500";
      default:
        return "text-red-500 border-red-500";
    }
  };

  const getTrendIcon = (trend: string) => {
    switch (trend) {
      case "upward":
        return <TrendingUp className="h-4 w-4 text-green-500" />;
      case "downward":
        return <TrendingDown className="h-4 w-4 text-red-500" />;
      default:
        return <BarChart3 className="h-4 w-4 text-yellow-500" />;
    }
  };

  return (
    <Card className="glassmorphic border-purple-500/20">
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-purple-500" />
            AI Market Analysis
          </CardTitle>
          <Button
            variant="outline"
            size="sm"
            onClick={loadAdvice}
            disabled={loading}
            className="gap-2"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>
        <p className="text-sm text-muted-foreground">
          AI-powered insights and recommendations
        </p>
      </CardHeader>

      <CardContent>
        {loading && !advice ? (
          <div className="flex flex-col items-center justify-center py-12">
            <Spinner size="lg" />
            <p className="text-sm text-muted-foreground mt-4">
              Analyzing market...
            </p>
          </div>
        ) : advice ? (
          <AnimatePresence mode="wait">
            <div className="space-y-4">
              {/* Quick Stats */}
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="grid grid-cols-2 md:grid-cols-4 gap-3"
              >
                <div className="p-3 bg-muted/30 rounded-lg">
                  <p className="text-xs text-muted-foreground mb-1">Sentiment</p>
                  <Badge
                    variant="outline"
                    className={`${getSentimentColor(advice.sentiment)} font-semibold`}
                  >
                    {advice.sentiment.toUpperCase()}
                  </Badge>
                </div>

                <div className="p-3 bg-muted/30 rounded-lg">
                  <p className="text-xs text-muted-foreground mb-1">Confidence</p>
                  <div className="flex items-center gap-1">
                    <span className="text-lg font-bold font-data">
                      {advice.confidence}%
                    </span>
                  </div>
                </div>

                <div className="p-3 bg-muted/30 rounded-lg">
                  <p className="text-xs text-muted-foreground mb-1">Trend</p>
                  <div className="flex items-center gap-1">
                    {getTrendIcon(advice.trend)}
                    <span className="text-sm font-semibold capitalize">
                      {advice.trend}
                    </span>
                  </div>
                </div>

                <div className="p-3 bg-muted/30 rounded-lg">
                  <p className="text-xs text-muted-foreground mb-1">Risk</p>
                  <Badge
                    variant="outline"
                    className={`${getRiskColor(advice.riskLevel)} font-semibold`}
                  >
                    {advice.riskLevel.toUpperCase()}
                  </Badge>
                </div>
              </motion.div>

              {/* Recommendation */}
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.1 }}
                className="p-4 bg-gradient-to-br from-purple-500/10 to-blue-500/10 rounded-lg border border-purple-500/20"
              >
                <div className="flex items-start gap-3">
                  <Target className="h-5 w-5 text-purple-500 mt-0.5" />
                  <div className="flex-1">
                    <h4 className="font-semibold mb-1">Recommendation</h4>
                    <p className="text-sm text-muted-foreground">
                      {advice.recommendation}
                    </p>
                  </div>
                </div>
              </motion.div>

              {/* Key Insights */}
              {advice.insights && advice.insights.length > 0 && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.2 }}
                >
                  <h4 className="font-semibold mb-2 flex items-center gap-2">
                    <Lightbulb className="h-4 w-4 text-yellow-500" />
                    Key Insights
                  </h4>
                  <div className="space-y-2">
                    {advice.insights.map((insight, index) => (
                      <motion.div
                        key={index}
                        initial={{ opacity: 0, x: -10 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: 0.3 + index * 0.05 }}
                        className="flex items-start gap-2 p-2 bg-muted/20 rounded"
                      >
                        <div className="h-1.5 w-1.5 rounded-full bg-purple-500 mt-2" />
                        <p className="text-sm flex-1">{insight}</p>
                      </motion.div>
                    ))}
                  </div>
                </motion.div>
              )}

              {/* Key Factors */}
              {advice.keyFactors && advice.keyFactors.length > 0 && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.4 }}
                >
                  <h4 className="font-semibold mb-2">Key Factors</h4>
                  <div className="flex flex-wrap gap-2">
                    {advice.keyFactors.map((factor, index) => (
                      <Badge key={index} variant="secondary">
                        {factor}
                      </Badge>
                    ))}
                  </div>
                </motion.div>
              )}

              {/* Prediction */}
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.5 }}
                className="p-3 bg-muted/30 rounded-lg"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-muted-foreground mb-1">
                      Predicted Outcome
                    </p>
                    <p className="font-semibold capitalize">
                      {advice.predictedOutcome}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground mb-1">
                      Suggested Action
                    </p>
                    <Badge variant="outline" className="font-semibold">
                      {advice.suggestedAction.replace("_", " ").toUpperCase()}
                    </Badge>
                  </div>
                </div>
              </motion.div>

              {/* Disclaimer */}
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.6 }}
                className="flex items-start gap-2 p-3 bg-yellow-500/10 border border-yellow-500/20 rounded-lg"
              >
                <AlertTriangle className="h-4 w-4 text-yellow-500 mt-0.5 flex-shrink-0" />
                <p className="text-xs text-muted-foreground">
                  This AI analysis is for informational purposes only and should not be
                  considered financial advice. Always do your own research before making
                  trading decisions.
                </p>
              </motion.div>
            </div>
          </AnimatePresence>
        ) : (
          <div className="text-center py-12">
            <Sparkles className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
            <p className="text-muted-foreground">
              Click refresh to get AI-powered market analysis
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
