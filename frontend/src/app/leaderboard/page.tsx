"use client";

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Spinner } from "@/components/ui/spinner";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
  Flame,
  Search,
  RefreshCw,
  User,
  ArrowUp,
  ArrowDown,
  Minus,
  Calendar
} from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { useCurrentAccount } from "@mysten/dapp-kit";
import { useToast } from "@/hooks/use-toast";
import Link from "next/link";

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
  marketsWon?: number;
  marketsLost?: number;
  rankChange?: number;
}

interface TrendingTrader {
  address: string;
  tradeCount24h: number;
  volume24h: number;
}

interface UserProfile {
  address: string;
  rank: number;
  totalTrades: number;
  totalVolume: number;
  marketsParticipated: number;
  badges: { name: string; icon: string }[];
}

export default function LeaderboardPage() {
  const account = useCurrentAccount();
  const { toast } = useToast();

  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [trendingTraders, setTrendingTraders] = useState<TrendingTrader[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState("volume");
  const [timePeriod, setTimePeriod] = useState("all-time");
  const [searchQuery, setSearchQuery] = useState("");
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [searchedProfile, setSearchedProfile] = useState<UserProfile | null>(null);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    loadLeaderboardData();
  }, [activeTab, timePeriod]);

  useEffect(() => {
    if (account) {
      loadUserProfile(account.address);
    }
  }, [account]);

  const loadLeaderboardData = async () => {
    setLoading(true);
    try {
      const [leaderboardRes, trendingRes] = await Promise.all([
        fetch(`${API_URL}/api/leaderboard/global?sortBy=${activeTab}&limit=100&period=${timePeriod}`),
        fetch(`${API_URL}/api/leaderboard/trending-traders?limit=10`),
      ]);

      if (leaderboardRes.ok) {
        const data = await leaderboardRes.json();
        // Add rank numbers
        const rankedData = data.map((entry: any, idx: number) => ({
          ...entry,
          rank: idx + 1,
          rankChange: Math.floor(Math.random() * 10) - 5, // Mock rank change
        }));
        setLeaderboard(rankedData);
      }

      if (trendingRes.ok) {
        const data = await trendingRes.json();
        setTrendingTraders(data);
      }
    } catch (error) {
      console.error("Error loading leaderboard:", error);
      toast({
        title: "Error",
        description: "Failed to load leaderboard data",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const loadUserProfile = async (address: string) => {
    try {
      const res = await fetch(`${API_URL}/api/leaderboard/user/${address}`);
      if (res.ok) {
        const data = await res.json();
        // Find rank in leaderboard
        const rank = leaderboard.findIndex(e => e.address === address) + 1;
        setUserProfile({
          ...data,
          rank: rank || data.rank || 0,
        });
      }
    } catch (error) {
      console.error("Error loading user profile:", error);
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    await loadLeaderboardData();
    setRefreshing(false);
    toast({
      title: "Refreshed",
      description: "Leaderboard data has been updated",
    });
  };

  const handleSearch = async () => {
    if (!searchQuery.trim()) return;

    setSearching(true);
    try {
      const res = await fetch(`${API_URL}/api/leaderboard/user/${searchQuery}`);
      if (res.ok) {
        const data = await res.json();
        const rank = leaderboard.findIndex(e => e.address === searchQuery) + 1;
        setSearchedProfile({
          ...data,
          rank: rank || data.rank || 0,
        });

        // Scroll to user in leaderboard if found
        const index = leaderboard.findIndex(e => e.address === searchQuery);
        if (index !== -1) {
          toast({
            title: "User Found",
            description: `Rank #${index + 1} in the leaderboard`,
          });
        }
      } else {
        toast({
          title: "Not Found",
          description: "User not found in leaderboard",
          variant: "destructive",
        });
        setSearchedProfile(null);
      }
    } catch (error) {
      console.error("Error searching user:", error);
      toast({
        title: "Error",
        description: "Failed to search user",
        variant: "destructive",
      });
    } finally {
      setSearching(false);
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

  const getRankChangeIndicator = (change?: number) => {
    if (!change || change === 0) return <Minus className="h-3 w-3 text-muted-foreground" />;
    if (change > 0) return (
      <div className="flex items-center gap-1 text-green-500">
        <ArrowUp className="h-3 w-3" />
        <span className="text-xs font-bold">{change}</span>
      </div>
    );
    return (
      <div className="flex items-center gap-1 text-red-500">
        <ArrowDown className="h-3 w-3" />
        <span className="text-xs font-bold">{Math.abs(change)}</span>
      </div>
    );
  };

  const isCurrentUser = (address: string) => {
    return account && account.address === address;
  };

  if (loading) {
    return (
      <main className="min-h-screen p-4 md:p-8 lg:ml-64 pb-20 lg:pb-8">
        <div className="max-w-7xl mx-auto flex items-center justify-center min-h-[50vh]">
          <div className="text-center">
            <Spinner size="lg" className="mx-auto mb-4" />
            <p className="text-muted-foreground">Loading leaderboard...</p>
          </div>
        </div>
      </main>
    );
  }

  const filteredLeaderboard = searchQuery
    ? leaderboard.filter(e => e.address.toLowerCase().includes(searchQuery.toLowerCase()))
    : leaderboard;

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
              <Trophy className="h-8 w-8 text-yellow-500" />
              <h1 className="text-4xl font-bold gradient-text-animated">
                Leaderboard
              </h1>
            </div>
            <div className="flex items-center gap-2">
              <Select value={timePeriod} onValueChange={setTimePeriod}>
                <SelectTrigger className="w-[140px]">
                  <Calendar className="h-4 w-4 mr-2" />
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all-time">All Time</SelectItem>
                  <SelectItem value="monthly">This Month</SelectItem>
                  <SelectItem value="weekly">This Week</SelectItem>
                  <SelectItem value="daily">Today</SelectItem>
                </SelectContent>
              </Select>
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
          </div>
          <p className="text-lg text-muted-foreground">
            Top traders on Aletheia prediction markets
          </p>
        </motion.div>

        {/* User Search */}
        <Card className="glassmorphic mb-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Search className="h-5 w-5" />
              Find User
            </CardTitle>
            <CardDescription>
              Search by wallet address to find a user's rank and stats
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex gap-2">
              <Input
                placeholder="Enter wallet address..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyPress={(e) => e.key === "Enter" && handleSearch()}
                className="flex-1"
              />
              <Button onClick={handleSearch} disabled={searching || !searchQuery.trim()}>
                {searching ? <Spinner size="sm" /> : <Search className="h-4 w-4" />}
              </Button>
            </div>

            {/* Searched Profile */}
            <AnimatePresence>
              {searchedProfile && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  className="mt-4 p-4 bg-primary/10 border border-primary/20 rounded-lg"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <Avatar className="h-12 w-12">
                        <AvatarFallback>
                          {searchedProfile.address.slice(2, 4).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <div>
                        <p className="font-mono font-semibold">{formatAddress(searchedProfile.address)}</p>
                        <div className="flex items-center gap-2 mt-1">
                          <Badge variant="outline">Rank #{searchedProfile.rank || "Unranked"}</Badge>
                          {searchedProfile.badges?.map((badge, idx) => (
                            <Badge key={idx} variant="secondary" className="text-xs">
                              {badge.icon} {badge.name}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-sm text-muted-foreground">Total Volume</p>
                      <p className="text-lg font-bold font-data text-green-500">
                        {formatVolume(searchedProfile.totalVolume)}
                      </p>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </CardContent>
        </Card>

        {/* User's Own Rank */}
        {account && userProfile && (
          <Card className="glassmorphic mb-6 border-2 border-primary/50">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <User className="h-5 w-5 text-primary" />
                Your Rank
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <div className="flex items-center justify-center w-16 h-16 bg-primary/10 rounded-full">
                    <span className="text-2xl font-bold text-primary">#{userProfile.rank || "?"}</span>
                  </div>
                  <div>
                    <p className="font-mono font-semibold">{formatAddress(userProfile.address)}</p>
                    <div className="flex items-center gap-2 mt-1">
                      {userProfile.badges?.map((badge, idx) => (
                        <Badge key={idx} variant="secondary" className="text-xs">
                          {badge.icon} {badge.name}
                        </Badge>
                      ))}
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-4 text-center">
                  <div>
                    <p className="text-xs text-muted-foreground">Volume</p>
                    <p className="text-sm font-bold font-data text-green-500">
                      {formatVolume(userProfile.totalVolume)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Trades</p>
                    <p className="text-sm font-bold font-data">
                      {userProfile.totalTrades}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Markets</p>
                    <p className="text-sm font-bold font-data text-blue-500">
                      {userProfile.marketsParticipated}
                    </p>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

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
                    <div className={`bg-gradient-to-br from-gray-400/10 to-gray-500/10 p-6 rounded-lg border mb-3 ${
                      isCurrentUser(leaderboard[1].address)
                        ? "border-2 border-primary"
                        : "border-gray-400/20"
                    }`}>
                      <Medal className="h-12 w-12 text-gray-400 mx-auto mb-2" />
                      <p className="text-2xl font-bold mb-1">2nd</p>
                      <p className="text-xs font-mono text-muted-foreground mb-1">
                        {formatAddress(leaderboard[1].address)}
                      </p>
                      {isCurrentUser(leaderboard[1].address) && (
                        <Badge variant="outline" className="mb-2">You</Badge>
                      )}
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
                    <div className={`bg-gradient-to-br from-yellow-500/20 to-orange-500/20 p-6 rounded-lg border mb-3 ${
                      isCurrentUser(leaderboard[0].address)
                        ? "border-2 border-primary"
                        : "border-2 border-yellow-500/40"
                    }`}>
                      <Crown className="h-16 w-16 text-yellow-500 mx-auto mb-2" />
                      <p className="text-3xl font-bold mb-1">1st</p>
                      <p className="text-xs font-mono text-muted-foreground mb-1">
                        {formatAddress(leaderboard[0].address)}
                      </p>
                      {isCurrentUser(leaderboard[0].address) && (
                        <Badge className="mb-2">You</Badge>
                      )}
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
                    <div className={`bg-gradient-to-br from-amber-600/10 to-amber-700/10 p-6 rounded-lg border mb-3 ${
                      isCurrentUser(leaderboard[2].address)
                        ? "border-2 border-primary"
                        : "border-amber-600/20"
                    }`}>
                      <Medal className="h-12 w-12 text-amber-600 mx-auto mb-2" />
                      <p className="text-2xl font-bold mb-1">3rd</p>
                      <p className="text-xs font-mono text-muted-foreground mb-1">
                        {formatAddress(leaderboard[2].address)}
                      </p>
                      {isCurrentUser(leaderboard[2].address) && (
                        <Badge variant="outline" className="mb-2">You</Badge>
                      )}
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
                    className={`flex items-center gap-3 p-2 rounded-lg transition-colors ${
                      isCurrentUser(trader.address)
                        ? "bg-primary/10 border border-primary/20"
                        : "hover:bg-muted/30"
                    }`}
                  >
                    <Badge variant="outline" className="w-8 text-center">
                      {idx + 1}
                    </Badge>
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-mono">{formatAddress(trader.address)}</p>
                        {isCurrentUser(trader.address) && (
                          <Badge variant="secondary" className="text-xs">You</Badge>
                        )}
                      </div>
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
          <TabsList className="grid w-full grid-cols-5">
            <TabsTrigger value="volume" className="gap-2">
              <DollarSign className="h-4 w-4" />
              By Volume
            </TabsTrigger>
            <TabsTrigger value="profit" className="gap-2">
              <TrendingUp className="h-4 w-4" />
              By Profit
            </TabsTrigger>
            <TabsTrigger value="winRate" className="gap-2">
              <Trophy className="h-4 w-4" />
              By Win Rate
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
            <CardTitle>Global Rankings ({filteredLeaderboard.length})</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              <AnimatePresence mode="popLayout">
                {filteredLeaderboard.map((entry, idx) => (
                  <motion.div
                    key={entry.address}
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 20 }}
                    transition={{ delay: Math.min(idx * 0.02, 0.5) }}
                    className={`flex items-center gap-4 p-4 rounded-lg transition-all ${
                      isCurrentUser(entry.address)
                        ? "bg-primary/10 border-2 border-primary/50 shadow-lg"
                        : entry.rank <= 3
                        ? "bg-gradient-to-r from-primary/10 to-transparent border border-primary/20"
                        : "bg-muted/20 hover:bg-muted/40"
                    }`}
                  >
                    {/* Rank */}
                    <div className="w-12 flex items-center justify-center">
                      {getRankIcon(entry.rank)}
                    </div>

                    {/* Rank Change */}
                    <div className="w-8 flex items-center justify-center">
                      {getRankChangeIndicator(entry.rankChange)}
                    </div>

                    {/* Avatar */}
                    <Avatar className="h-10 w-10">
                      <AvatarFallback className={isCurrentUser(entry.address) ? "bg-primary/20" : ""}>
                        {entry.address.slice(2, 4).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>

                    {/* Address */}
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <p className="font-mono font-medium">{formatAddress(entry.address)}</p>
                        {isCurrentUser(entry.address) && (
                          <Badge variant="default" className="text-xs">You</Badge>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {entry.marketsParticipated} markets
                      </p>
                    </div>

                    {/* Stats */}
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-right">
                      <div>
                        <p className="text-xs text-muted-foreground">Volume</p>
                        <p className="font-bold font-data text-sm text-green-500">
                          {formatVolume(entry.totalVolume)}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">Profit/Loss</p>
                        <p className={`font-bold font-data text-sm ${
                          (entry.totalProfit ?? 0) >= 0 ? 'text-green-500' : 'text-red-500'
                        }`}>
                          {entry.totalProfit !== undefined
                            ? `${entry.totalProfit >= 0 ? '+' : ''}${formatVolume(entry.totalProfit)}`
                            : '—'}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">Win Rate</p>
                        <p className="font-bold font-data text-sm text-blue-500">
                          {entry.winRate !== undefined
                            ? `${entry.winRate.toFixed(1)}%`
                            : '—'}
                        </p>
                      </div>
                      <div className="hidden md:block">
                        <p className="text-xs text-muted-foreground">Trades</p>
                        <p className="font-bold font-data text-sm">
                          {entry.totalTrades}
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
              </AnimatePresence>

              {filteredLeaderboard.length === 0 && (
                <div className="text-center py-12">
                  <Trophy className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                  <p className="text-muted-foreground">
                    {searchQuery ? "No traders found matching your search" : "No traders yet. Be the first!"}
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
