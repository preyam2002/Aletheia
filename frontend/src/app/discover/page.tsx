"use client";

import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Spinner } from "@/components/ui/spinner";
import {
  TrendingUp,
  Flame,
  Search,
  Filter,
  Clock,
  Users,
  DollarSign,
  BarChart3,
  Tag
} from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001";

interface TrendingMarket {
  marketId: string;
  statement: string;
  category: string;
  isResolved: boolean;
  closeTime: number;
  createdAt: number;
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

export default function DiscoverPage() {
  const [trendingMarkets, setTrendingMarkets] = useState<TrendingMarket[]>([]);
  const [hotMarkets, setHotMarkets] = useState<HotMarket[]>([]);
  const [categories, setCategories] = useState<CategoryStat[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchLoading, setSearchLoading] = useState(false);
  const [activeTab, setActiveTab] = useState("trending");

  useEffect(() => {
    loadDiscoverData();
  }, []);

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

  const loadDiscoverData = async () => {
    setLoading(true);
    try {
      const [trendingRes, hotRes, categoriesRes] = await Promise.all([
        fetch(`${API_URL}/api/markets/discover/trending?limit=10`),
        fetch(`${API_URL}/api/markets/discover/hot?limit=10`),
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
        setCategories(data.filter((c: CategoryStat) => c._id)); // Filter out null categories
      }
    } catch (error) {
      console.error("Error loading discover data:", error);
    } finally {
      setLoading(false);
    }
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
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));

    if (days > 0) return `${days}d ${hours}h`;
    if (hours > 0) return `${hours}h`;
    return "Closing soon";
  };

  if (loading) {
    return (
      <main className="min-h-screen p-4 md:p-8 lg:ml-64 pb-20 lg:pb-8">
        <div className="max-w-7xl mx-auto flex items-center justify-center min-h-[50vh]">
          <Spinner size="lg" />
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen p-4 md:p-8 lg:ml-64 pb-20 lg:pb-8">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-8"
        >
          <div className="flex items-center gap-3 mb-2">
            <Search className="h-8 w-8 text-primary" />
            <h1 className="text-4xl font-bold gradient-text-animated">
              Discover Markets
            </h1>
          </div>
          <p className="text-lg text-muted-foreground">
            Find trending markets, explore categories, and discover opportunities
          </p>
        </motion.div>

        {/* Search Bar */}
        <Card className="glassmorphic mb-8">
          <CardContent className="p-6">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-5 w-5 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search markets..."
                className="pl-10 text-lg h-12"
              />
              {searchLoading && (
                <Spinner size="sm" className="absolute right-3 top-1/2 transform -translate-y-1/2" />
              )}
            </div>

            {/* Search Results */}
            {searchResults.length > 0 && (
              <div className="mt-4 space-y-2 max-h-96 overflow-y-auto">
                {searchResults.map((market) => (
                  <Link key={market.marketId} href={`/market/${market.marketId}`}>
                    <div className="p-3 bg-muted/30 rounded-lg hover:bg-muted/50 transition-colors cursor-pointer">
                      <p className="font-medium line-clamp-1">{market.statement}</p>
                      <div className="flex items-center gap-2 mt-1">
                        <Badge variant="outline" className="text-xs">
                          {market.category || "other"}
                        </Badge>
                        {market.isResolved ? (
                          <Badge variant="secondary" className="text-xs">Resolved</Badge>
                        ) : (
                          <Badge variant="default" className="text-xs">Active</Badge>
                        )}
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Categories */}
        <Card className="glassmorphic mb-8">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Tag className="h-5 w-5" />
              Browse by Category
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-2">
              {categories.map((cat) => (
                <Link key={cat._id} href={`/markets?category=${cat._id}`}>
                  <Button variant="outline" className="gap-2">
                    {cat._id}
                    <Badge variant="secondary" className="text-xs">
                      {cat.activeCount}/{cat.count}
                    </Badge>
                  </Button>
                </Link>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Trending & Hot Tabs */}
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="grid w-full grid-cols-2 mb-6">
            <TabsTrigger value="trending" className="gap-2">
              <TrendingUp className="h-4 w-4" />
              Trending
            </TabsTrigger>
            <TabsTrigger value="hot" className="gap-2">
              <Flame className="h-4 w-4" />
              Hot
            </TabsTrigger>
          </TabsList>

          {/* Trending Markets */}
          <TabsContent value="trending">
            <div className="grid gap-4">
              {trendingMarkets.map((market, idx) => (
                <motion.div
                  key={market.marketId}
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: idx * 0.05 }}
                >
                  <Link href={`/market/${market.marketId}`}>
                    <Card className="glassmorphic hover:border-primary/50 transition-all cursor-pointer">
                      <CardContent className="p-6">
                        <div className="flex items-start justify-between gap-4">
                          <div className="flex-1">
                            <div className="flex items-center gap-2 mb-2">
                              <Badge variant="outline">#{idx + 1}</Badge>
                              <Badge variant="secondary">{market.category || "other"}</Badge>
                              {!market.isResolved && (
                                <Badge variant="default" className="gap-1">
                                  <Clock className="h-3 w-3" />
                                  {getTimeUntilClose(market.closeTime)}
                                </Badge>
                              )}
                            </div>
                            <h3 className="text-lg font-semibold mb-3 line-clamp-2">
                              {market.statement}
                            </h3>
                            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                              <div className="flex items-center gap-2">
                                <DollarSign className="h-4 w-4 text-green-500" />
                                <div>
                                  <p className="text-xs text-muted-foreground">Volume 24h</p>
                                  <p className="font-semibold font-data">
                                    {formatVolume(market.trending.volume24h)}
                                  </p>
                                </div>
                              </div>
                              <div className="flex items-center gap-2">
                                <BarChart3 className="h-4 w-4 text-blue-500" />
                                <div>
                                  <p className="text-xs text-muted-foreground">Trades 24h</p>
                                  <p className="font-semibold font-data">
                                    {market.trending.tradeCount24h}
                                  </p>
                                </div>
                              </div>
                              <div className="flex items-center gap-2">
                                <TrendingUp className="h-4 w-4 text-primary" />
                                <div>
                                  <p className="text-xs text-muted-foreground">Trending</p>
                                  <p className="font-semibold text-primary">Top {idx + 1}</p>
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  </Link>
                </motion.div>
              ))}

              {trendingMarkets.length === 0 && (
                <Card className="glassmorphic">
                  <CardContent className="p-12 text-center">
                    <TrendingUp className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                    <p className="text-muted-foreground">
                      No trending markets in the last 24 hours
                    </p>
                  </CardContent>
                </Card>
              )}
            </div>
          </TabsContent>

          {/* Hot Markets */}
          <TabsContent value="hot">
            <div className="grid gap-4">
              {hotMarkets.map((market, idx) => (
                <motion.div
                  key={market.marketId}
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: idx * 0.05 }}
                >
                  <Link href={`/market/${market.marketId}`}>
                    <Card className="glassmorphic hover:border-orange-500/50 transition-all cursor-pointer">
                      <CardContent className="p-6">
                        <div className="flex items-start justify-between gap-4">
                          <div className="flex-1">
                            <div className="flex items-center gap-2 mb-2">
                              <Badge className="bg-gradient-to-r from-orange-500 to-red-500">
                                <Flame className="h-3 w-3 mr-1" />
                                #{idx + 1} HOT
                              </Badge>
                              <Badge variant="secondary">{market.category || "other"}</Badge>
                            </div>
                            <h3 className="text-lg font-semibold mb-3 line-clamp-2">
                              {market.statement}
                            </h3>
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
                                  <p className="text-xs text-muted-foreground">Score</p>
                                  <p className="font-semibold font-data text-sm">
                                    {market.hot.score.toFixed(0)}
                                  </p>
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  </Link>
                </motion.div>
              ))}

              {hotMarkets.length === 0 && (
                <Card className="glassmorphic">
                  <CardContent className="p-12 text-center">
                    <Flame className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                    <p className="text-muted-foreground">
                      No hot markets right now
                    </p>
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
