'use client';

import { useCurrentAccount } from '@mysten/dapp-kit';
import { useUserStats, useGlobalStats, useLeaderboard } from '@/hooks/useAnalytics';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Spinner } from '@/components/ui/spinner';
import { LoadingState } from '@/components/ui/loading-state';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  TrendingUp,
  TrendingDown,
  Activity,
  DollarSign,
  Trophy,
  Target,
  BarChart3,
  Users,
  Wallet,
} from 'lucide-react';
import { MARKET_CATEGORIES } from '@/lib/categories';
import { motion } from 'framer-motion';

export default function AnalyticsPage() {
  const account = useCurrentAccount();
  const { stats: userStats, loading: userLoading } = useUserStats();
  const { stats: globalStats, loading: globalLoading } = useGlobalStats();
  const { leaderboard: profitLeaderboard, loading: leaderLoading } = useLeaderboard('profit', 10);

  if (!account) {
    return (
      <div className="container mx-auto px-4 py-8">
        <Card className="glassmorphic">
          <CardContent className="text-center py-12">
            <Wallet className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
            <p className="text-muted-foreground">
              Connect your wallet to view your analytics
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const formatSUI = (amount: number) => {
    return (amount / 1_000_000_000).toFixed(4);
  };

  const formatPercent = (value: number) => {
    return value.toFixed(2);
  };

  return (
    <div className="container mx-auto px-4 py-8 space-y-8">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold mb-2">Analytics Dashboard</h1>
        <p className="text-muted-foreground">
          Track your trading performance and compare with other traders
        </p>
      </div>

      {/* Global Stats */}
      <div>
        <h2 className="text-xl font-semibold mb-4">Platform Statistics</h2>
        <div className="grid gap-4 md:grid-cols-4">
          <Card className="glassmorphic">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Total Volume</CardTitle>
              <DollarSign className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              {globalLoading ? (
                <Spinner size="sm" />
              ) : (
                <>
                  <div className="text-2xl font-bold">
                    {formatSUI(globalStats?.totalVolume || 0)} SUI
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    {formatSUI(globalStats?.volume24h || 0)} SUI (24h)
                  </p>
                </>
              )}
            </CardContent>
          </Card>

          <Card className="glassmorphic">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Total Trades</CardTitle>
              <Activity className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              {globalLoading ? (
                <Spinner size="sm" />
              ) : (
                <>
                  <div className="text-2xl font-bold">
                    {globalStats?.totalTrades || 0}
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    {globalStats?.trades24h || 0} (24h)
                  </p>
                </>
              )}
            </CardContent>
          </Card>

          <Card className="glassmorphic">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Active Markets</CardTitle>
              <Target className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              {globalLoading ? (
                <Spinner size="sm" />
              ) : (
                <div className="text-2xl font-bold">
                  {globalStats?.markets || 0}
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="glassmorphic">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Traders</CardTitle>
              <Users className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              {globalLoading ? (
                <Spinner size="sm" />
              ) : (
                <div className="text-2xl font-bold">
                  {globalStats?.users || 0}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* User Stats */}
      <div>
        <h2 className="text-xl font-semibold mb-4">Your Performance</h2>
        {userLoading ? (
          <Card className="glassmorphic">
            <CardContent className="flex justify-center py-12">
              <Spinner />
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <Card className="glassmorphic">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Total Profit/Loss</CardTitle>
                {(userStats?.totalProfit || 0) >= 0 ? (
                  <TrendingUp className="h-4 w-4 text-green-500" />
                ) : (
                  <TrendingDown className="h-4 w-4 text-red-500" />
                )}
              </CardHeader>
              <CardContent>
                <div
                  className={`text-2xl font-bold ${
                    (userStats?.totalProfit || 0) >= 0
                      ? 'text-green-500'
                      : 'text-red-500'
                  }`}
                >
                  {(userStats?.totalProfit || 0) >= 0 ? '+' : ''}
                  {formatSUI(userStats?.totalProfit || 0)} SUI
                </div>
              </CardContent>
            </Card>

            <Card className="glassmorphic">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Win Rate</CardTitle>
                <Trophy className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">
                  {formatPercent(userStats?.winRate || 0)}%
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  {userStats?.marketsWon || 0}W / {userStats?.marketsLost || 0}L
                </p>
              </CardContent>
            </Card>

            <Card className="glassmorphic">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Total Volume</CardTitle>
                <BarChart3 className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">
                  {formatSUI(userStats?.totalVolume || 0)} SUI
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  {userStats?.totalTrades || 0} trades
                </p>
              </CardContent>
            </Card>

            <Card className="glassmorphic">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Markets Traded</CardTitle>
                <Target className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">
                  {userStats?.marketsTraded || 0}
                </div>
              </CardContent>
            </Card>
          </div>
        )}
      </div>

      {/* Category Breakdown */}
      {userStats && userStats.categoryBreakdown.length > 0 && (
        <div>
          <h2 className="text-xl font-semibold mb-4">Performance by Category</h2>
          <Card className="glassmorphic">
            <CardContent className="pt-6">
              <div className="space-y-4">
                {userStats.categoryBreakdown.map((cat) => {
                  const categoryInfo = MARKET_CATEGORIES.find(
                    (c) => c.id === cat.category
                  );
                  const Icon = categoryInfo?.icon;

                  return (
                    <div
                      key={cat.category}
                      className="flex items-center justify-between p-4 rounded-lg bg-muted/30"
                    >
                      <div className="flex items-center gap-3">
                        {Icon && <Icon className={`h-5 w-5 ${categoryInfo.color}`} />}
                        <div>
                          <p className="font-medium">{categoryInfo?.label || cat.category}</p>
                          <p className="text-sm text-muted-foreground">
                            {cat.trades} trades • {formatSUI(cat.volume)} SUI volume
                          </p>
                        </div>
                      </div>
                      <Badge
                        variant="outline"
                        className={
                          cat.profit >= 0
                            ? 'text-green-500 border-green-500'
                            : 'text-red-500 border-red-500'
                        }
                      >
                        {cat.profit >= 0 ? '+' : ''}
                        {formatSUI(cat.profit)} SUI
                      </Badge>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Leaderboard */}
      <div>
        <h2 className="text-xl font-semibold mb-4">Top Traders</h2>
        <Card className="glassmorphic">
          <CardContent className="pt-6">
            {leaderLoading ? (
              <div className="flex justify-center py-8">
                <Spinner />
              </div>
            ) : profitLeaderboard.length > 0 ? (
              <div className="space-y-3">
                {profitLeaderboard.map((entry, index) => (
                  <div
                    key={entry.userAddress}
                    className="flex items-center justify-between p-4 rounded-lg bg-muted/30"
                  >
                    <div className="flex items-center gap-4">
                      <div
                        className={`flex items-center justify-center w-8 h-8 rounded-full ${
                          index === 0
                            ? 'bg-yellow-500/20 text-yellow-500'
                            : index === 1
                            ? 'bg-gray-400/20 text-gray-400'
                            : index === 2
                            ? 'bg-orange-500/20 text-orange-500'
                            : 'bg-muted text-muted-foreground'
                        }`}
                      >
                        {index + 1}
                      </div>
                      <div>
                        <p className="font-mono text-sm">
                          {entry.userAddress === account.address
                            ? 'You'
                            : `${entry.userAddress.slice(0, 6)}...${entry.userAddress.slice(-4)}`}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {entry.totalTrades} trades • {formatPercent(entry.winRate)}% win rate
                        </p>
                      </div>
                    </div>
                    <Badge
                      variant="outline"
                      className={
                        entry.totalProfit >= 0
                          ? 'text-green-500 border-green-500'
                          : 'text-red-500 border-red-500'
                      }
                    >
                      {entry.totalProfit >= 0 ? '+' : ''}
                      {formatSUI(entry.totalProfit)} SUI
                    </Badge>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-center text-muted-foreground py-8">
                No leaderboard data available yet
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
