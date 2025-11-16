"use client";

import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Spinner } from "@/components/ui/spinner";
import { Sparkles, RefreshCw, TrendingUp, Lightbulb, Copy, Check } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001";

interface MarketSuggestion {
  statement: string;
  category: string;
  description: string;
  reasoning: string;
  suggestedDuration: number;
  estimatedProbability: number;
  trending: boolean;
  tags: string[];
}

interface AIMarketSuggestionsProps {
  category?: string;
  onSelectSuggestion?: (suggestion: MarketSuggestion) => void;
}

export function AIMarketSuggestions({
  category,
  onSelectSuggestion,
}: AIMarketSuggestionsProps) {
  const [suggestions, setSuggestions] = useState<MarketSuggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);

  useEffect(() => {
    loadSuggestions();
  }, [category]);

  const loadSuggestions = async () => {
    setLoading(true);
    try {
      const url = category
        ? `${API_URL}/api/ai/suggestions?count=5&category=${category}`
        : `${API_URL}/api/ai/suggestions?count=5`;

      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        setSuggestions(data);
      }
    } catch (error) {
      console.error("Error loading AI suggestions:", error);
    } finally {
      setLoading(false);
    }
  };

  const copyToClipboard = async (text: string, index: number) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIndex(index);
      setTimeout(() => setCopiedIndex(null), 2000);
    } catch (error) {
      console.error("Failed to copy:", error);
    }
  };

  const formatProbability = (bps: number) => {
    return `${(bps / 100).toFixed(1)}%`;
  };

  return (
    <Card className="glassmorphic">
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-purple-500" />
            AI Market Suggestions
          </CardTitle>
          <Button
            variant="outline"
            size="sm"
            onClick={loadSuggestions}
            disabled={loading}
            className="gap-2"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>
        <p className="text-sm text-muted-foreground">
          AI-powered market ideas based on trending topics
        </p>
      </CardHeader>
      <CardContent>
        {loading && suggestions.length === 0 ? (
          <div className="flex items-center justify-center py-12">
            <Spinner size="lg" />
          </div>
        ) : (
          <div className="space-y-4">
            <AnimatePresence mode="popLayout">
              {suggestions.map((suggestion, index) => (
                <motion.div
                  key={`${suggestion.statement}-${index}`}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -20 }}
                  transition={{ delay: index * 0.1 }}
                  className="p-4 bg-gradient-to-br from-purple-500/5 to-blue-500/5 rounded-lg border border-purple-500/20 hover:border-purple-500/40 transition-all"
                >
                  {/* Header */}
                  <div className="flex items-start gap-3 mb-3">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-2">
                        <Badge variant="secondary">{suggestion.category}</Badge>
                        {suggestion.trending && (
                          <Badge className="bg-gradient-to-r from-orange-500 to-red-500 gap-1">
                            <TrendingUp className="h-3 w-3" />
                            Trending
                          </Badge>
                        )}
                        <Badge variant="outline" className="text-xs">
                          {suggestion.suggestedDuration} days
                        </Badge>
                      </div>
                      <h4 className="font-semibold leading-snug mb-2">
                        {suggestion.statement}
                      </h4>
                      <p className="text-sm text-muted-foreground mb-2">
                        {suggestion.description}
                      </p>
                    </div>
                  </div>

                  {/* Stats */}
                  <div className="grid grid-cols-2 gap-3 mb-3 p-3 bg-muted/30 rounded">
                    <div>
                      <p className="text-xs text-muted-foreground mb-1">
                        AI Estimate
                      </p>
                      <p className="text-lg font-bold font-data text-purple-500">
                        {formatProbability(suggestion.estimatedProbability)} YES
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground mb-1">
                        Duration
                      </p>
                      <p className="text-lg font-bold font-data">
                        {suggestion.suggestedDuration}d
                      </p>
                    </div>
                  </div>

                  {/* Reasoning */}
                  <div className="mb-3 p-3 bg-muted/20 rounded">
                    <div className="flex items-start gap-2">
                      <Lightbulb className="h-4 w-4 text-yellow-500 mt-0.5 flex-shrink-0" />
                      <p className="text-xs text-muted-foreground">
                        {suggestion.reasoning}
                      </p>
                    </div>
                  </div>

                  {/* Tags */}
                  <div className="flex flex-wrap gap-1 mb-3">
                    {suggestion.tags.map((tag, idx) => (
                      <Badge key={idx} variant="outline" className="text-xs">
                        {tag}
                      </Badge>
                    ))}
                  </div>

                  {/* Actions */}
                  <div className="flex gap-2">
                    {onSelectSuggestion && (
                      <Button
                        size="sm"
                        onClick={() => onSelectSuggestion(suggestion)}
                        className="flex-1"
                      >
                        Use This Idea
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => copyToClipboard(suggestion.statement, index)}
                    >
                      {copiedIndex === index ? (
                        <Check className="h-4 w-4 text-green-500" />
                      ) : (
                        <Copy className="h-4 w-4" />
                      )}
                    </Button>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>

            {suggestions.length === 0 && !loading && (
              <div className="text-center py-12">
                <Sparkles className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                <p className="text-muted-foreground">
                  Click refresh to generate AI-powered market suggestions
                </p>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
