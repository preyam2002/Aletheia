"use client";

import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Spinner } from "@/components/ui/spinner";
import {
  Trophy,
  Medal,
  TrendingUp,
  Users,
  DollarSign,
  BarChart3,
  Star,
  Crown,
  Award,
  Flame
} from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001";

interface LeaderboardEntry {
  address: string;
  totalTrades: number;
  totalVolume: number;
  marketsParticipated: number;
  avgTradeSize: number;
  rank: number;
  totalProfit?: number;
  winRate?: number;
}

interface TrendingTrader {
  address: string;
  tradeCount24h: number;
  volume24h: number;
}

export default function LeaderboardPage() {
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [trendingTraders, setTrendingTraders] = useState<TrendingTrader[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("volume");

  useEffect(() => {
    loadLeaderboardData();
  }, [activeTab]);

  const loadLeaderboardData = async () => {
    setLoading(true);
    try {
      const [leaderboardRes, trendingRes] = await Promise.all([
        fetch(`${API_URL}/api/leaderboard/global?sortBy=${activeTab}&limit=100`),
        fetch(`${API_URL}/api/leaderboard/trending-traders?limit=10`),
      ]);

      if (leaderboardRes.ok) {
        const data = await leaderboardRes.json();
        setLeaderboard(data);
      }

      if (trendingRes.ok) {
        const data = await trendingRes.json();
        setTrendingTraders(data);
      }
    } catch (error) {
      console.error("Error loading leaderboard:", error);
    } finally {
      setLoading(false);
    }
  };

  const formatAddress = (address: string) => {
    return `${address.slice(0, 6)}...${address.slice(-4)}`;
  };

  const formatVolume = (volume: number) => {
    if (volume >= 1_000_000_000) {
      return `${(volume / 1_000_000_000).toFixed(2)} SUI`;
    }
    return `${(volume / 1_000_000_000).toFixed(4)} SUI`;
  };

  const getRankIcon = (rank: number) => {
    switch (rank) {
      case 1:
        return <Crown className="h-6 w-6 text-yellow-500" />;
      case 2:
        return <Medal className="h-6 w-6 text-gray-400" />;
      case 3:
        return <Medal className="h-6 w-6 text-amber-600" />;
      default:
        return <span className="text-lg font-bold text-muted-foreground">#{rank}</span>;
    }
  };

  const getRankBadgeVariant = (rank: number) => {
    if (rank === 1) return "default";
    if (rank <= 3) return "secondary";
    if (rank <= 10) return "outline";
    return "outline";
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
            <Trophy className="h-8 w-8 text-yellow-500" />
            <h1 className="text-4xl font-bold gradient-text-animated">
              Leaderboard
            </h1>
          </div>
          <p className="text-lg text-muted-foreground">
            Top traders on Aletheia prediction markets
          </p>
        </motion.div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
          {/* Top 3 Podium */}
          <Card className="glassmorphic lg:col-span-2">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Award className="h-5 w-5 text-yellow-500" />
                Top 3 Traders
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-3 gap-4">
                {/* 2nd Place */}
                {leaderboard[1] && (
                  <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.1 }}
                    className="text-center"
                  >
                    <div className="bg-gradient-to-br from-gray-400/10 to-gray-500/10 p-6 rounded-lg border border-gray-400/20 mb-3">
                      <Medal className="h-12 w-12 text-gray-400 mx-auto mb-2" />
                      <p className="text-2xl font-bold mb-1">2nd</p>
                      <p className="text-xs font-mono text-muted-foreground mb-3">
                        {formatAddress(leaderboard[1].address)}
                      </p>
                      <div className="space-y-1">
                        <p className="text-sm text-muted-foreground">Volume</p>
                        <p className="text-lg font-bold font-data text-green-500">
                          {formatVolume(leaderboard[1].totalVolume)}
                        </p>
                      </div>
                    </div>
                  </motion.div>
                )}

                {/* 1st Place */}
                {leaderboard[0] && (
                  <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="text-center -mt-4"
                  >
                    <div className="bg-gradient-to-br from-yellow-500/20 to-orange-500/20 p-6 rounded-lg border-2 border-yellow-500/40 mb-3">
                      <Crown className="h-16 w-16 text-yellow-500 mx-auto mb-2" />
                      <p className="text-3xl font-bold mb-1">1st</p>
                      <p className="text-xs font-mono text-muted-foreground mb-3">
                        {formatAddress(leaderboard[0].address)}
                      </p>
                      <div className="space-y-1">
                        <p className="text-sm text-muted-foreground">Volume</p>
                        <p className="text-xl font-bold font-data text-yellow-500">
                          {formatVolume(leaderboard[0].totalVolume)}
                        </p>
                      </div>
                    </div>
                  </motion.div>
                )}

                {/* 3rd Place */}
                {leaderboard[2] && (
                  <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.2 }}
                    className="text-center"
                  >
                    <div className="bg-gradient-to-br from-amber-600/10 to-amber-700/10 p-6 rounded-lg border border-amber-600/20 mb-3">
                      <Medal className="h-12 w-12 text-amber-600 mx-auto mb-2" />
                      <p className="text-2xl font-bold mb-1">3rd</p>
                      <p className="text-xs font-mono text-muted-foreground mb-3">
                        {formatAddress(leaderboard[2].address)}
                      </p>
                      <div className="space-y-1">
                        <p className="text-sm text-muted-foreground">Volume</p>
                        <p className="text-lg font-bold font-data text-amber-600">
                          {formatVolume(leaderboard[2].totalVolume)}
                        </p>
                      </div>
                    </div>
                  </motion.div>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Trending Traders */}
          <Card className="glassmorphic">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Flame className="h-5 w-5 text-orange-500" />
                Trending 24h
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {trendingTraders.slice(0, 5).map((trader, idx) => (
                  <motion.div
                    key={trader.address}
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: idx * 0.05 }}
                    className="flex items-center gap-3 p-2 rounded-lg hover:bg-muted/30 transition-colors"
                  >
                    <Badge variant="outline" className="w-8 text-center">
                      {idx + 1}
                    </Badge>
                    <div className="flex-1">
                      <p className="text-sm font-mono">{formatAddress(trader.address)}</p>
                      <p className="text-xs text-muted-foreground">
                        {trader.tradeCount24h} trades
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-bold font-data text-green-500">
                        {formatVolume(trader.volume24h)}
                      </p>
                    </div>
                  </motion.div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Tabs */}
        <Tabs value={activeTab} onValueChange={setActiveTab} className="mb-6">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="volume" className="gap-2">
              <DollarSign className="h-4 w-4" />
              By Volume
            </TabsTrigger>
            <TabsTrigger value="trades" className="gap-2">
              <BarChart3 className="h-4 w-4" />
              By Trades
            </TabsTrigger>
            <TabsTrigger value="markets" className="gap-2">
              <Users className="h-4 w-4" />
              By Markets
            </TabsTrigger>
          </TabsList>
        </Tabs>

        {/* Full Leaderboard */}
        <Card className="glassmorphic">
          <CardHeader>
            <CardTitle>Global Rankings</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {leaderboard.map((entry, idx) => (
                <motion.div
                  key={entry.address}
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: Math.min(idx * 0.02, 0.5) }}
                  className={`flex items-center gap-4 p-4 rounded-lg transition-all ${
                    entry.rank <= 3
                      ? "bg-gradient-to-r from-primary/10 to-transparent border border-primary/20"
                      : "bg-muted/20 hover:bg-muted/40"
                  }`}
                >
                  {/* Rank */}
                  <div className="w-12 flex items-center justify-center">
                    {getRankIcon(entry.rank)}
                  </div>

                  {/* Avatar */}
                  <Avatar className="h-10 w-10">
                    <AvatarFallback>
                      {entry.address.slice(2, 4).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>

                  {/* Address */}
                  <div className="flex-1">
                    <p className="font-mono font-medium">{formatAddress(entry.address)}</p>
                    <p className="text-xs text-muted-foreground">
                      {entry.marketsParticipated} markets
                    </p>
                  </div>

                  {/* Stats */}
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-4 text-right">
                    <div>
                      <p className="text-xs text-muted-foreground">Volume</p>
                      <p className="font-bold font-data text-sm text-green-500">
                        {formatVolume(entry.totalVolume)}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Trades</p>
                      <p className="font-bold font-data text-sm">
                        {entry.totalTrades}
                      </p>
                    </div>
                    <div className="hidden md:block">
                      <p className="text-xs text-muted-foreground">Avg Size</p>
                      <p className="font-bold font-data text-sm text-blue-500">
                        {formatVolume(entry.avgTradeSize)}
                      </p>
                    </div>
                  </div>

                  {/* Badge for top 10 */}
                  {entry.rank <= 10 && (
                    <Badge variant={getRankBadgeVariant(entry.rank)}>
                      Top {entry.rank <= 3 ? 3 : 10}
                    </Badge>
                  )}
                </motion.div>
              ))}

              {leaderboard.length === 0 && (
                <div className="text-center py-12">
                  <Trophy className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                  <p className="text-muted-foreground">
                    No traders yet. Be the first!
                  </p>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
