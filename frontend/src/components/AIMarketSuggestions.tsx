"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Spinner } from "@/components/ui/spinner";
import {
  Sparkles, RefreshCw, TrendingUp, Lightbulb, Copy, Check,
  ThumbsUp, ThumbsDown, Plus, Info, Clock, History,
  User, Filter, ChevronLeft, ChevronRight, Settings
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useCurrentAccount } from "@mysten/dapp-kit";
import { useToast } from "@/hooks/use-toast";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger
} from "@/components/ui/tooltip";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001";

interface MarketSuggestion {
  _id?: string;
  statement: string;
  category: string;
  description: string;
  reasoning: string;
  suggestedDuration: number;
  estimatedProbability: number;
  trending: boolean;
  tags: string[];
  votes?: {
    upvotes: number;
    downvotes: number;
    userVote?: 'up' | 'down' | null;
  };
  createdAt?: string;
}

interface AIMarketSuggestionsProps {
  category?: string;
  onSelectSuggestion?: (suggestion: MarketSuggestion) => void;
}

export function AIMarketSuggestions({
  category,
  onSelectSuggestion,
}: AIMarketSuggestionsProps) {
  const router = useRouter();
  const account = useCurrentAccount();
  const { toast } = useToast();

  const [suggestions, setSuggestions] = useState<MarketSuggestion[]>([]);
  const [history, setHistory] = useState<MarketSuggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  const [activeTab, setActiveTab] = useState<"current" | "history">("current");

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const itemsPerPage = 5;

  // Settings
  const [personalizedMode, setPersonalizedMode] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [refreshInterval, setRefreshInterval] = useState(60); // seconds
  const [sortBy, setSortBy] = useState<"recent" | "popular" | "trending">("recent");

  useEffect(() => {
    loadSuggestions();
  }, [category, personalizedMode, currentPage, sortBy]);

  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (autoRefresh) {
      interval = setInterval(() => {
        loadSuggestions(true);
      }, refreshInterval * 1000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [autoRefresh, refreshInterval, personalizedMode, currentPage, sortBy]);

  const loadSuggestions = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      let url = `${API_URL}/api/ai/suggestions?count=${itemsPerPage}&page=${currentPage}&sort=${sortBy}`;

      if (category) {
        url += `&category=${category}`;
      }

      if (personalizedMode && account) {
        url += `&personalized=true&address=${account.address}`;
      }

      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        setSuggestions(data.suggestions || data);
        setTotalPages(data.totalPages || 1);

        if (!silent) {
          toast({
            title: "Suggestions Loaded",
            description: personalizedMode
              ? "AI-personalized suggestions based on your trading history"
              : "Latest AI-generated market suggestions",
          });
        }
      }
    } catch (error) {
      console.error("Error loading AI suggestions:", error);
      if (!silent) {
        toast({
          title: "Error",
          description: "Failed to load suggestions",
          variant: "destructive",
        });
      }
    } finally {
      if (!silent) setLoading(false);
    }
  };

  const loadHistory = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/api/ai/suggestions/history?page=${currentPage}&limit=${itemsPerPage}`);
      if (res.ok) {
        const data = await res.json();
        setHistory(data.suggestions || data);
        setTotalPages(data.totalPages || 1);
      }
    } catch (error) {
      console.error("Error loading suggestion history:", error);
      toast({
        title: "Error",
        description: "Failed to load suggestion history",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleVote = async (suggestionId: string, voteType: 'up' | 'down') => {
    if (!account) {
      toast({
        title: "Connect Wallet",
        description: "Please connect your wallet to vote",
        variant: "destructive",
      });
      return;
    }

    try {
      const res = await fetch(`${API_URL}/api/ai/vote`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          suggestionId,
          voteType,
          address: account.address,
        }),
      });

      if (res.ok) {
        const updatedSuggestion = await res.json();

        // Update local state
        setSuggestions(prev => prev.map(s =>
          s._id === suggestionId ? { ...s, votes: updatedSuggestion.votes } : s
        ));

        toast({
          title: "Vote Recorded",
          description: `You ${voteType === 'up' ? 'upvoted' : 'downvoted'} this suggestion`,
        });
      }
    } catch (error) {
      console.error("Error voting:", error);
      toast({
        title: "Error",
        description: "Failed to record vote",
        variant: "destructive",
      });
    }
  };

  const createFromSuggestion = (suggestion: MarketSuggestion) => {
    if (!account) {
      toast({
        title: "Connect Wallet",
        description: "Please connect your wallet to create a market",
        variant: "destructive",
      });
      return;
    }

    // Navigate to create-market with pre-filled data
    const queryParams = new URLSearchParams({
      statement: suggestion.statement,
      description: suggestion.description,
      category: suggestion.category,
      duration: suggestion.suggestedDuration.toString(),
      initialProbability: suggestion.estimatedProbability.toString(),
      tags: suggestion.tags.join(','),
    });

    router.push(`/create-market?${queryParams.toString()}`);

    toast({
      title: "Suggestion Loaded",
      description: "Market form pre-filled with AI suggestion",
    });
  };

  const copyToClipboard = async (text: string, index: number) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIndex(index);
      setTimeout(() => setCopiedIndex(null), 2000);
      toast({
        title: "Copied",
        description: "Market statement copied to clipboard",
      });
    } catch (error) {
      console.error("Failed to copy:", error);
    }
  };

  const formatProbability = (bps: number) => {
    return `${(bps / 100).toFixed(1)}%`;
  };

  const handleTabChange = (value: string) => {
    setActiveTab(value as "current" | "history");
    setCurrentPage(1);
    if (value === "history") {
      loadHistory();
    }
  };

  const renderSuggestion = (suggestion: MarketSuggestion, index: number) => (
    <motion.div
      key={suggestion._id || `${suggestion.statement}-${index}`}
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -20 }}
      transition={{ delay: index * 0.1 }}
      className="p-4 bg-gradient-to-br from-purple-500/5 to-blue-500/5 rounded-lg border border-purple-500/20 hover:border-purple-500/40 transition-all"
    >
      {/* Header */}
      <div className="flex items-start gap-3 mb-3">
        <div className="flex-1">
          <div className="flex items-center gap-2 mb-2 flex-wrap">
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Badge variant="secondary" className="cursor-help">
                    {suggestion.category}
                  </Badge>
                </TooltipTrigger>
                <TooltipContent>
                  <p>Market category</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>

            {suggestion.trending && (
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Badge className="bg-gradient-to-r from-orange-500 to-red-500 gap-1 cursor-help">
                      <TrendingUp className="h-3 w-3" />
                      Trending
                    </Badge>
                  </TooltipTrigger>
                  <TooltipContent>
                    <p>Currently trending topic</p>
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            )}

            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Badge variant="outline" className="text-xs cursor-help gap-1">
                    <Clock className="h-3 w-3" />
                    {suggestion.suggestedDuration} days
                  </Badge>
                </TooltipTrigger>
                <TooltipContent>
                  <p>AI-recommended market duration</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>

            {suggestion.votes && (
              <div className="flex items-center gap-1 ml-auto">
                <Badge variant="outline" className="gap-1 text-green-600 border-green-600/30">
                  <ThumbsUp className="h-3 w-3" />
                  {suggestion.votes.upvotes || 0}
                </Badge>
                <Badge variant="outline" className="gap-1 text-red-600 border-red-600/30">
                  <ThumbsDown className="h-3 w-3" />
                  {suggestion.votes.downvotes || 0}
                </Badge>
              </div>
            )}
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
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <div className="cursor-help">
                <p className="text-xs text-muted-foreground mb-1 flex items-center gap-1">
                  <Info className="h-3 w-3" />
                  AI Estimate
                </p>
                <p className="text-lg font-bold font-data text-purple-500">
                  {formatProbability(suggestion.estimatedProbability)} YES
                </p>
              </div>
            </TooltipTrigger>
            <TooltipContent>
              <p>AI-predicted probability for YES outcome</p>
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>

        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <div className="cursor-help">
                <p className="text-xs text-muted-foreground mb-1 flex items-center gap-1">
                  <Info className="h-3 w-3" />
                  Duration
                </p>
                <p className="text-lg font-bold font-data">
                  {suggestion.suggestedDuration}d
                </p>
              </div>
            </TooltipTrigger>
            <TooltipContent>
              <p>Suggested time until market closes</p>
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
      </div>

      {/* Reasoning */}
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger asChild>
            <div className="mb-3 p-3 bg-muted/20 rounded cursor-help">
              <div className="flex items-start gap-2">
                <Lightbulb className="h-4 w-4 text-yellow-500 mt-0.5 flex-shrink-0" />
                <p className="text-xs text-muted-foreground">
                  {suggestion.reasoning}
                </p>
              </div>
            </div>
          </TooltipTrigger>
          <TooltipContent>
            <p>AI reasoning for this suggestion</p>
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>

      {/* Tags */}
      <div className="flex flex-wrap gap-1 mb-3">
        {suggestion.tags.map((tag, idx) => (
          <TooltipProvider key={idx}>
            <Tooltip>
              <TooltipTrigger asChild>
                <Badge variant="outline" className="text-xs cursor-help">
                  {tag}
                </Badge>
              </TooltipTrigger>
              <TooltipContent>
                <p>Topic tag: {tag}</p>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        ))}
      </div>

      {/* Actions */}
      <div className="flex gap-2 flex-wrap">
        <Button
          size="sm"
          onClick={() => createFromSuggestion(suggestion)}
          className="flex-1 gap-2"
        >
          <Plus className="h-4 w-4" />
          Create Market
        </Button>

        {suggestion._id && (
          <>
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    size="sm"
                    variant={suggestion.votes?.userVote === 'up' ? 'default' : 'outline'}
                    onClick={() => handleVote(suggestion._id!, 'up')}
                    className="gap-1"
                  >
                    <ThumbsUp className="h-4 w-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>
                  <p>Upvote this suggestion</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>

            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    size="sm"
                    variant={suggestion.votes?.userVote === 'down' ? 'default' : 'outline'}
                    onClick={() => handleVote(suggestion._id!, 'down')}
                    className="gap-1"
                  >
                    <ThumbsDown className="h-4 w-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>
                  <p>Downvote this suggestion</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          </>
        )}

        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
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
            </TooltipTrigger>
            <TooltipContent>
              <p>Copy market statement</p>
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
      </div>
    </motion.div>
  );

  return (
    <Card className="glassmorphic">
      <CardHeader>
        <div className="flex items-center justify-between mb-4">
          <CardTitle className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-purple-500" />
            AI Market Suggestions
          </CardTitle>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => loadSuggestions()}
              disabled={loading}
              className="gap-2"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </Button>
          </div>
        </div>

        {/* Settings Panel */}
        <div className="space-y-3 p-4 bg-muted/20 rounded-lg border border-muted">
          <div className="flex items-center justify-between gap-4 flex-wrap">
            {/* Personalized Mode */}
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <div className="flex items-center gap-2 cursor-help">
                    <Switch
                      id="personalized"
                      checked={personalizedMode}
                      onCheckedChange={setPersonalizedMode}
                      disabled={!account}
                    />
                    <Label htmlFor="personalized" className="flex items-center gap-1 cursor-pointer">
                      <User className="h-4 w-4" />
                      Personalized
                    </Label>
                  </div>
                </TooltipTrigger>
                <TooltipContent>
                  <p>Get AI suggestions based on your trading history</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>

            {/* Auto Refresh */}
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <div className="flex items-center gap-2 cursor-help">
                    <Switch
                      id="auto-refresh"
                      checked={autoRefresh}
                      onCheckedChange={setAutoRefresh}
                    />
                    <Label htmlFor="auto-refresh" className="flex items-center gap-1 cursor-pointer">
                      <RefreshCw className="h-4 w-4" />
                      Auto-Refresh
                    </Label>
                  </div>
                </TooltipTrigger>
                <TooltipContent>
                  <p>Automatically refresh suggestions at intervals</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>

            {/* Refresh Interval */}
            {autoRefresh && (
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <div className="flex items-center gap-2 cursor-help">
                      <Settings className="h-4 w-4 text-muted-foreground" />
                      <Select
                        value={refreshInterval.toString()}
                        onValueChange={(value) => setRefreshInterval(Number(value))}
                      >
                        <SelectTrigger className="w-[120px] h-8">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="30">30 seconds</SelectItem>
                          <SelectItem value="60">1 minute</SelectItem>
                          <SelectItem value="120">2 minutes</SelectItem>
                          <SelectItem value="300">5 minutes</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </TooltipTrigger>
                  <TooltipContent>
                    <p>Set auto-refresh interval</p>
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            )}

            {/* Sort By */}
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <div className="flex items-center gap-2 cursor-help">
                    <Filter className="h-4 w-4 text-muted-foreground" />
                    <Select
                      value={sortBy}
                      onValueChange={(value) => setSortBy(value as "recent" | "popular" | "trending")}
                    >
                      <SelectTrigger className="w-[140px] h-8">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="recent">Most Recent</SelectItem>
                        <SelectItem value="popular">Most Popular</SelectItem>
                        <SelectItem value="trending">Trending</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </TooltipTrigger>
                <TooltipContent>
                  <p>Sort suggestions by different criteria</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          </div>

          {!account && personalizedMode && (
            <p className="text-xs text-muted-foreground italic">
              Connect your wallet to enable personalized suggestions
            </p>
          )}
        </div>
      </CardHeader>

      <CardContent>
        <Tabs value={activeTab} onValueChange={handleTabChange} className="space-y-4">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="current" className="gap-2">
              <Sparkles className="h-4 w-4" />
              Current Suggestions
            </TabsTrigger>
            <TabsTrigger value="history" className="gap-2">
              <History className="h-4 w-4" />
              History
            </TabsTrigger>
          </TabsList>

          <TabsContent value="current">
            {loading && suggestions.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12">
                <Spinner size="lg" />
                <p className="text-sm text-muted-foreground mt-4">
                  Generating AI suggestions...
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                <AnimatePresence mode="popLayout">
                  {suggestions.map((suggestion, index) => renderSuggestion(suggestion, index))}
                </AnimatePresence>

                {suggestions.length === 0 && !loading && (
                  <div className="text-center py-12">
                    <Sparkles className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                    <p className="text-muted-foreground mb-2">
                      No suggestions available
                    </p>
                    <p className="text-sm text-muted-foreground">
                      Click refresh to generate AI-powered market suggestions
                    </p>
                  </div>
                )}

                {/* Pagination */}
                {totalPages > 1 && (
                  <div className="flex items-center justify-center gap-2 pt-4">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                      disabled={currentPage === 1 || loading}
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </Button>
                    <span className="text-sm text-muted-foreground">
                      Page {currentPage} of {totalPages}
                    </span>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                      disabled={currentPage === totalPages || loading}
                    >
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                  </div>
                )}
              </div>
            )}
          </TabsContent>

          <TabsContent value="history">
            {loading && history.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12">
                <Spinner size="lg" />
                <p className="text-sm text-muted-foreground mt-4">
                  Loading suggestion history...
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                <AnimatePresence mode="popLayout">
                  {history.map((suggestion, index) => renderSuggestion(suggestion, index))}
                </AnimatePresence>

                {history.length === 0 && !loading && (
                  <div className="text-center py-12">
                    <History className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                    <p className="text-muted-foreground">
                      No suggestion history available
                    </p>
                  </div>
                )}

                {/* Pagination */}
                {totalPages > 1 && (
                  <div className="flex items-center justify-center gap-2 pt-4">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                      disabled={currentPage === 1 || loading}
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </Button>
                    <span className="text-sm text-muted-foreground">
                      Page {currentPage} of {totalPages}
                    </span>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                      disabled={currentPage === totalPages || loading}
                    >
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                  </div>
                )}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}
