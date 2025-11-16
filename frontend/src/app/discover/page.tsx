"use client";

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Spinner } from "@/components/ui/spinner";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  TrendingUp,
  Flame,
  Search,
  Filter,
  Clock,
  Users,
  DollarSign,
  BarChart3,
  Tag,
  RefreshCw,
  X,
  Bookmark,
  BookmarkCheck,
  Info,
  Share2,
  Eye,
  Activity,
} from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001";

interface TrendingMarket {
  marketId: string;
  statement: string;
  category: string;
  isResolved: boolean;
  closeTime: number;
  createdAt: number;
  probabilityYes?: number;
  trending: {
    volume24h: number;
    tradeCount24h: number;
    lastTradeTime: number;
  };
}

interface HotMarket {
  marketId: string;
  statement: string;
  category: string;
  isResolved: boolean;
  closeTime: number;
  probabilityYes?: number;
  hot: {
    score: number;
    volume24h: number;
    tradeCount24h: number;
    uniqueTraders24h: number;
  };
}

interface CategoryStat {
  _id: string;
  count: number;
  activeCount: number;
}

interface DiscoverStats {
  totalMarkets: number;
  activeMarkets: number;
  resolvedToday: number;
  volumeToday: number;
}

export default function DiscoverPage() {
  const [trendingMarkets, setTrendingMarkets] = useState<TrendingMarket[]>([]);
  const [hotMarkets, setHotMarkets] = useState<HotMarket[]>([]);
  const [categories, setCategories] = useState<CategoryStat[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchLoading, setSearchLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState("trending");
  const [timePeriod, setTimePeriod] = useState("24h");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [savedSearches, setSavedSearches] = useState<string[]>([]);
  const [showFilters, setShowFilters] = useState(false);
  const [stats, setStats] = useState<DiscoverStats>({
    totalMarkets: 0,
    activeMarkets: 0,
    resolvedToday: 0,
    volumeToday: 0,
  });
  const { toast } = useToast();

  useEffect(() => {
    loadDiscoverData();
    loadSavedSearches();
  }, [timePeriod]);

  useEffect(() => {
    if (searchQuery.trim().length >= 2) {
      const timeoutId = setTimeout(() => {
        performSearch(searchQuery);
      }, 500);
      return () => clearTimeout(timeoutId);
    } else {
      setSearchResults([]);
    }
  }, [searchQuery]);

  const loadSavedSearches = () => {
    const saved = localStorage.getItem("aletheia_saved_searches");
    if (saved) {
      setSavedSearches(JSON.parse(saved));
    }
  };

  const saveSearch = (query: string) => {
    if (!query.trim() || savedSearches.includes(query)) return;
    const updated = [...savedSearches, query].slice(-5); // Keep last 5
    setSavedSearches(updated);
    localStorage.setItem("aletheia_saved_searches", JSON.stringify(updated));
    toast({
      title: "Search Saved",
      description: "You can quickly access this search later",
    });
  };

  const removeSavedSearch = (query: string) => {
    const updated = savedSearches.filter((s) => s !== query);
    setSavedSearches(updated);
    localStorage.setItem("aletheia_saved_searches", JSON.stringify(updated));
  };

  const loadDiscoverData = async () => {
    setLoading(true);
    try {
      const limit = timePeriod === "24h" ? 10 : timePeriod === "7d" ? 15 : 20;

      const [trendingRes, hotRes, categoriesRes] = await Promise.all([
        fetch(`${API_URL}/api/markets/discover/trending?limit=${limit}`),
        fetch(`${API_URL}/api/markets/discover/hot?limit=${limit}`),
        fetch(`${API_URL}/api/markets/discover/categories`),
      ]);

      if (trendingRes.ok) {
        const data = await trendingRes.json();
        setTrendingMarkets(data);
      }

      if (hotRes.ok) {
        const data = await hotRes.json();
        setHotMarkets(data);
      }

      if (categoriesRes.ok) {
        const data = await categoriesRes.json();
        const filtered = data.filter((c: CategoryStat) => c._id);
        setCategories(filtered);

        // Calculate stats
        const totalMarkets = filtered.reduce((sum: number, c: CategoryStat) => sum + c.count, 0);
        const activeMarkets = filtered.reduce((sum: number, c: CategoryStat) => sum + c.activeCount, 0);
        setStats({
          totalMarkets,
          activeMarkets,
          resolvedToday: 0, // Would need backend endpoint
          volumeToday: 0, // Would need backend endpoint
        });
      }
    } catch (error) {
      console.error("Error loading discover data:", error);
      toast({
        title: "Error",
        description: "Failed to load market data. Please try again.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    await loadDiscoverData();
    setRefreshing(false);
    toast({
      title: "Refreshed",
      description: "Market data has been updated",
    });
  };

  const performSearch = async (query: string) => {
    setSearchLoading(true);
    try {
      const res = await fetch(
        `${API_URL}/api/markets/discover/search?q=${encodeURIComponent(query)}`
      );
      if (res.ok) {
        const data = await res.json();
        setSearchResults(data);
      }
    } catch (error) {
      console.error("Error searching:", error);
    } finally {
      setSearchLoading(false);
    }
  };

  const formatVolume = (volume: number) => {
    if (volume >= 1_000_000_000) {
      return `${(volume / 1_000_000_000).toFixed(2)} SUI`;
    }
    return `${(volume / 1_000_000_000).toFixed(4)} SUI`;
  };

  const getTimeUntilClose = (closeTime: number) => {
    const now = Date.now();
    const diff = closeTime - now;
    if (diff < 0) return "Closed";

    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));

    if (days > 0) return `${days}d ${hours}h`;
    if (hours > 0) return `${hours}h ${minutes}m`;
    if (minutes > 0) return `${minutes}m`;
    return "Closing soon";
  };

  const formatProbability = (prob?: number) => {
    if (prob === undefined) return "N/A";
    return `${(prob / 100).toFixed(1)}%`;
  };

  const shareMarket = (marketId: string, statement: string) => {
    const url = `${window.location.origin}/market/${marketId}`;
    if (navigator.share) {
      navigator.share({
        title: statement,
        url: url,
      });
    } else {
      navigator.clipboard.writeText(url);
      toast({
        title: "Link Copied",
        description: "Market link copied to clipboard",
      });
    }
  };

  const filterMarkets = <T extends TrendingMarket | HotMarket>(markets: T[]): T[] => {
    let filtered = [...markets];

    if (selectedCategory !== "all") {
      filtered = filtered.filter((m) => m.category === selectedCategory);
    }

    if (statusFilter === "active") {
      filtered = filtered.filter((m) => !m.isResolved && Date.now() < m.closeTime);
    } else if (statusFilter === "closed") {
      filtered = filtered.filter((m) => m.isResolved || Date.now() >= m.closeTime);
    }

    return filtered;
  };

  if (loading) {
    return (
      <main className="min-h-screen p-4 md:p-8 lg:ml-64 pb-20 lg:pb-8">
        <div className="max-w-7xl mx-auto flex items-center justify-center min-h-[50vh]">
          <div className="text-center">
            <Spinner size="lg" className="mx-auto mb-4" />
            <p className="text-muted-foreground">Loading discovery data...</p>
          </div>
        </div>
      </main>
    );
  }

  const filteredTrending = filterMarkets(trendingMarkets);
  const filteredHot = filterMarkets(hotMarkets);

  return (
    <main className="min-h-screen p-4 md:p-8 lg:ml-64 pb-20 lg:pb-8">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-6"
        >
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-3">
              <Search className="h-8 w-8 text-primary" />
              <h1 className="text-4xl font-bold gradient-text-animated">
                Discover Markets
              </h1>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={handleRefresh}
              disabled={refreshing}
              className="gap-2"
            >
              <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
              Refresh
            </Button>
          </div>
          <p className="text-lg text-muted-foreground">
            Find trending markets, explore categories, and discover opportunities
          </p>
        </motion.div>

        {/* Quick Stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
          <Card className="glassmorphic">
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <Activity className="h-8 w-8 text-primary" />
                <div>
                  <p className="text-xs text-muted-foreground">Total Markets</p>
                  <p className="text-2xl font-bold font-data">{stats.totalMarkets}</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="glassmorphic">
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <Eye className="h-8 w-8 text-green-500" />
                <div>
                  <p className="text-xs text-muted-foreground">Active Now</p>
                  <p className="text-2xl font-bold font-data text-green-500">{stats.activeMarkets}</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="glassmorphic">
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <Flame className="h-8 w-8 text-orange-500" />
                <div>
                  <p className="text-xs text-muted-foreground">Hot Markets</p>
                  <p className="text-2xl font-bold font-data text-orange-500">{hotMarkets.length}</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="glassmorphic">
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <TrendingUp className="h-8 w-8 text-blue-500" />
                <div>
                  <p className="text-xs text-muted-foreground">Trending</p>
                  <p className="text-2xl font-bold font-data text-blue-500">{trendingMarkets.length}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Search Bar */}
        <Card className="glassmorphic mb-6">
          <CardContent className="p-6">
            <div className="space-y-4">
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-5 w-5 text-muted-foreground" />
                  <Input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search markets by keywords..."
                    className="pl-10 text-lg h-12"
                  />
                  {searchLoading && (
                    <Spinner size="sm" className="absolute right-3 top-1/2 transform -translate-y-1/2" />
                  )}
                  {searchQuery && !searchLoading && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="absolute right-1 top-1/2 transform -translate-y-1/2 h-8 w-8 p-0"
                      onClick={() => setSearchQuery("")}
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  )}
                </div>
                {searchQuery && !savedSearches.includes(searchQuery) && (
                  <Button
                    variant="outline"
                    size="icon"
                    onClick={() => saveSearch(searchQuery)}
                    title="Save this search"
                  >
                    <Bookmark className="h-4 w-4" />
                  </Button>
                )}
                <Button
                  variant="outline"
                  onClick={() => setShowFilters(!showFilters)}
                  className="gap-2"
                >
                  <Filter className="h-4 w-4" />
                  Filters
                </Button>
              </div>

              {/* Saved Searches */}
              {savedSearches.length > 0 && !searchQuery && (
                <div className="flex flex-wrap gap-2">
                  <span className="text-sm text-muted-foreground">Quick searches:</span>
                  {savedSearches.map((saved) => (
                    <Badge
                      key={saved}
                      variant="outline"
                      className="gap-2 cursor-pointer hover:bg-accent"
                      onClick={() => setSearchQuery(saved)}
                    >
                      <BookmarkCheck className="h-3 w-3" />
                      {saved}
                      <X
                        className="h-3 w-3 hover:text-destructive"
                        onClick={(e) => {
                          e.stopPropagation();
                          removeSavedSearch(saved);
                        }}
                      />
                    </Badge>
                  ))}
                </div>
              )}

              {/* Advanced Filters */}
              <AnimatePresence>
                {showFilters && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4 border-t"
                  >
                    <div>
                      <label className="text-sm font-medium mb-2 block">Category</label>
                      <Select value={selectedCategory} onValueChange={setSelectedCategory}>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">All Categories</SelectItem>
                          {categories.map((cat) => (
                            <SelectItem key={cat._id} value={cat._id}>
                              {cat._id} ({cat.activeCount})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div>
                      <label className="text-sm font-medium mb-2 block">Status</label>
                      <Select value={statusFilter} onValueChange={setStatusFilter}>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">All Status</SelectItem>
                          <SelectItem value="active">Active Only</SelectItem>
                          <SelectItem value="closed">Closed Only</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div>
                      <label className="text-sm font-medium mb-2 block">Time Period</label>
                      <Select value={timePeriod} onValueChange={setTimePeriod}>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="24h">Last 24 Hours</SelectItem>
                          <SelectItem value="7d">Last 7 Days</SelectItem>
                          <SelectItem value="30d">Last 30 Days</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Search Results */}
              <AnimatePresence>
                {searchResults.length > 0 && (
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="space-y-2 max-h-96 overflow-y-auto"
                  >
                    <p className="text-sm text-muted-foreground">
                      Found {searchResults.length} market{searchResults.length !== 1 ? "s" : ""}
                    </p>
                    {searchResults.map((market) => (
                      <Link key={market.marketId} href={`/market/${market.marketId}`}>
                        <div className="p-3 bg-muted/30 rounded-lg hover:bg-muted/50 transition-colors cursor-pointer group">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex-1">
                              <p className="font-medium line-clamp-1 group-hover:text-primary transition-colors">
                                {market.statement}
                              </p>
                              <div className="flex items-center gap-2 mt-1 flex-wrap">
                                <Badge variant="outline" className="text-xs">
                                  {market.category || "other"}
                                </Badge>
                                {market.isResolved ? (
                                  <Badge variant="secondary" className="text-xs">Resolved</Badge>
                                ) : (
                                  <Badge variant="default" className="text-xs">Active</Badge>
                                )}
                                {market.probabilityYes !== undefined && (
                                  <span className="text-xs text-muted-foreground">
                                    YES: {formatProbability(market.probabilityYes)}
                                  </span>
                                )}
                              </div>
                            </div>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 opacity-0 group-hover:opacity-100"
                              onClick={(e) => {
                                e.preventDefault();
                                shareMarket(market.marketId, market.statement);
                              }}
                            >
                              <Share2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                      </Link>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </CardContent>
        </Card>

        {/* Categories */}
        <Card className="glassmorphic mb-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Tag className="h-5 w-5" />
              Browse by Category
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-2">
              {categories.slice(0, 10).map((cat) => (
                <Link key={cat._id} href={`/?category=${cat._id}`}>
                  <Button variant="outline" className="gap-2">
                    {cat._id}
                    <Badge variant="secondary" className="text-xs">
                      {cat.activeCount}/{cat.count}
                    </Badge>
                  </Button>
                </Link>
              ))}
              {categories.length > 10 && (
                <Button variant="ghost" className="text-xs">
                  +{categories.length - 10} more
                </Button>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Trending & Hot Tabs */}
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <div className="flex items-center justify-between mb-4">
            <TabsList className="grid grid-cols-2 w-full max-w-md">
              <TabsTrigger value="trending" className="gap-2">
                <TrendingUp className="h-4 w-4" />
                Trending ({filteredTrending.length})
              </TabsTrigger>
              <TabsTrigger value="hot" className="gap-2">
                <Flame className="h-4 w-4" />
                Hot ({filteredHot.length})
              </TabsTrigger>
            </TabsList>
            <div className="flex items-center gap-2">
              <Info className="h-4 w-4 text-muted-foreground" />
              <span className="text-sm text-muted-foreground hidden md:block">
                {activeTab === "trending"
                  ? "Sorted by volume in last " + timePeriod
                  : "Sorted by activity score"}
              </span>
            </div>
          </div>

          {/* Trending Markets */}
          <TabsContent value="trending">
            <div className="grid gap-4">
              <AnimatePresence mode="popLayout">
                {filteredTrending.map((market, idx) => (
                  <motion.div
                    key={market.marketId}
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 20 }}
                    transition={{ delay: idx * 0.05 }}
                  >
                    <Link href={`/market/${market.marketId}`}>
                      <Card className="glassmorphic hover:border-primary/50 transition-all cursor-pointer group">
                        <CardContent className="p-6">
                          <div className="flex items-start justify-between gap-4">
                            <div className="flex-1">
                              <div className="flex items-center gap-2 mb-2 flex-wrap">
                                <Badge variant="outline">#{idx + 1}</Badge>
                                <Badge variant="secondary">{market.category || "other"}</Badge>
                                {!market.isResolved && Date.now() < market.closeTime && (
                                  <Badge variant="default" className="gap-1">
                                    <Clock className="h-3 w-3" />
                                    {getTimeUntilClose(market.closeTime)}
                                  </Badge>
                                )}
                                {market.isResolved && (
                                  <Badge variant="outline" className="text-xs">Resolved</Badge>
                                )}
                              </div>
                              <h3 className="text-lg font-semibold mb-2 line-clamp-2 group-hover:text-primary transition-colors">
                                {market.statement}
                              </h3>
                              {market.probabilityYes !== undefined && (
                                <div className="mb-3">
                                  <div className="flex items-center justify-between text-sm mb-1">
                                    <span className="text-muted-foreground">Current Odds</span>
                                    <span className="font-semibold">
                                      YES {formatProbability(market.probabilityYes)} / NO {formatProbability(10000 - market.probabilityYes)}
                                    </span>
                                  </div>
                                  <div className="h-2 bg-muted rounded-full overflow-hidden">
                                    <div
                                      className="h-full bg-gradient-to-r from-green-500 to-green-600 transition-all"
                                      style={{ width: `${market.probabilityYes / 100}%` }}
                                    />
                                  </div>
                                </div>
                              )}
                              <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                                <div className="flex items-center gap-2">
                                  <DollarSign className="h-4 w-4 text-green-500" />
                                  <div>
                                    <p className="text-xs text-muted-foreground">Volume {timePeriod}</p>
                                    <p className="font-semibold font-data text-sm">
                                      {formatVolume(market.trending.volume24h)}
                                    </p>
                                  </div>
                                </div>
                                <div className="flex items-center gap-2">
                                  <BarChart3 className="h-4 w-4 text-blue-500" />
                                  <div>
                                    <p className="text-xs text-muted-foreground">Trades {timePeriod}</p>
                                    <p className="font-semibold font-data text-sm">
                                      {market.trending.tradeCount24h}
                                    </p>
                                  </div>
                                </div>
                                <div className="flex items-center gap-2">
                                  <TrendingUp className="h-4 w-4 text-primary" />
                                  <div>
                                    <p className="text-xs text-muted-foreground">Rank</p>
                                    <p className="font-semibold text-primary text-sm">
                                      #{idx + 1} Trending
                                    </p>
                                  </div>
                                </div>
                              </div>
                            </div>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="opacity-0 group-hover:opacity-100 transition-opacity"
                              onClick={(e) => {
                                e.preventDefault();
                                shareMarket(market.marketId, market.statement);
                              }}
                            >
                              <Share2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </CardContent>
                      </Card>
                    </Link>
                  </motion.div>
                ))}
              </AnimatePresence>

              {filteredTrending.length === 0 && (
                <Card className="glassmorphic">
                  <CardContent className="p-12 text-center">
                    <TrendingUp className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                    <p className="text-muted-foreground mb-2">
                      No trending markets match your filters
                    </p>
                    <Button variant="outline" size="sm" onClick={() => {
                      setSelectedCategory("all");
                      setStatusFilter("all");
                    }}>
                      Clear Filters
                    </Button>
                  </CardContent>
                </Card>
              )}
            </div>
          </TabsContent>

          {/* Hot Markets */}
          <TabsContent value="hot">
            <div className="grid gap-4">
              <AnimatePresence mode="popLayout">
                {filteredHot.map((market, idx) => (
                  <motion.div
                    key={market.marketId}
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 20 }}
                    transition={{ delay: idx * 0.05 }}
                  >
                    <Link href={`/market/${market.marketId}`}>
                      <Card className="glassmorphic hover:border-orange-500/50 transition-all cursor-pointer group">
                        <CardContent className="p-6">
                          <div className="flex items-start justify-between gap-4">
                            <div className="flex-1">
                              <div className="flex items-center gap-2 mb-2 flex-wrap">
                                <Badge className="bg-gradient-to-r from-orange-500 to-red-500 gap-1">
                                  <Flame className="h-3 w-3" />
                                  #{idx + 1} HOT
                                </Badge>
                                <Badge variant="secondary">{market.category || "other"}</Badge>
                                {!market.isResolved && Date.now() < market.closeTime && (
                                  <Badge variant="default" className="gap-1">
                                    <Clock className="h-3 w-3" />
                                    {getTimeUntilClose(market.closeTime)}
                                  </Badge>
                                )}
                              </div>
                              <h3 className="text-lg font-semibold mb-2 line-clamp-2 group-hover:text-orange-500 transition-colors">
                                {market.statement}
                              </h3>
                              {market.probabilityYes !== undefined && (
                                <div className="mb-3">
                                  <div className="flex items-center justify-between text-sm mb-1">
                                    <span className="text-muted-foreground">Current Odds</span>
                                    <span className="font-semibold">
                                      YES {formatProbability(market.probabilityYes)} / NO {formatProbability(10000 - market.probabilityYes)}
                                    </span>
                                  </div>
                                  <div className="h-2 bg-muted rounded-full overflow-hidden">
                                    <div
                                      className="h-full bg-gradient-to-r from-orange-500 to-red-500 transition-all"
                                      style={{ width: `${market.probabilityYes / 100}%` }}
                                    />
                                  </div>
                                </div>
                              )}
                              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                                <div className="flex items-center gap-2">
                                  <DollarSign className="h-4 w-4 text-green-500" />
                                  <div>
                                    <p className="text-xs text-muted-foreground">Volume</p>
                                    <p className="font-semibold font-data text-sm">
                                      {formatVolume(market.hot.volume24h)}
                                    </p>
                                  </div>
                                </div>
                                <div className="flex items-center gap-2">
                                  <BarChart3 className="h-4 w-4 text-blue-500" />
                                  <div>
                                    <p className="text-xs text-muted-foreground">Trades</p>
                                    <p className="font-semibold font-data text-sm">
                                      {market.hot.tradeCount24h}
                                    </p>
                                  </div>
                                </div>
                                <div className="flex items-center gap-2">
                                  <Users className="h-4 w-4 text-purple-500" />
                                  <div>
                                    <p className="text-xs text-muted-foreground">Traders</p>
                                    <p className="font-semibold font-data text-sm">
                                      {market.hot.uniqueTraders24h}
                                    </p>
                                  </div>
                                </div>
                                <div className="flex items-center gap-2">
                                  <Flame className="h-4 w-4 text-orange-500" />
                                  <div>
                                    <p className="text-xs text-muted-foreground">Hot Score</p>
                                    <p className="font-semibold font-data text-sm text-orange-500">
                                      {market.hot.score.toFixed(0)}
                                    </p>
                                  </div>
                                </div>
                              </div>
                            </div>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="opacity-0 group-hover:opacity-100 transition-opacity"
                              onClick={(e) => {
                                e.preventDefault();
                                shareMarket(market.marketId, market.statement);
                              }}
                            >
                              <Share2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </CardContent>
                      </Card>
                    </Link>
                  </motion.div>
                ))}
              </AnimatePresence>

              {filteredHot.length === 0 && (
                <Card className="glassmorphic">
                  <CardContent className="p-12 text-center">
                    <Flame className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                    <p className="text-muted-foreground mb-2">
                      No hot markets match your filters
                    </p>
                    <Button variant="outline" size="sm" onClick={() => {
                      setSelectedCategory("all");
                      setStatusFilter("all");
                    }}>
                      Clear Filters
                    </Button>
                  </CardContent>
                </Card>
              )}
            </div>
          </TabsContent>
        </Tabs>
      </div>
    </main>
  );
}
