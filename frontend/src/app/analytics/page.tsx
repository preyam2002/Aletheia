'use client';

import { useState, useEffect, useMemo } from 'react';
import { useCurrentAccount } from '@mysten/dapp-kit';
import { useUserStats, useGlobalStats, useLeaderboard } from '@/hooks/useAnalytics';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { LoadingState } from '@/components/ui/loading-state';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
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
  Download,
  Calendar,
  LineChart,
  PieChart,
} from 'lucide-react';
import { MARKET_CATEGORIES } from '@/lib/categories';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  Title,
  Tooltip,
  Legend,
  Filler,
  ArcElement,
} from 'chart.js';
import { Line, Bar, Pie } from 'react-chartjs-2';
import { useToast } from '@/hooks/use-toast';

// Register Chart.js components
ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  Title,
  Tooltip,
  Legend,
  Filler,
  ArcElement
);

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

export default function AnalyticsPage() {
  const account = useCurrentAccount();
  const { toast } = useToast();
  const { stats: userStats, loading: userLoading } = useUserStats();
  const { stats: globalStats, loading: globalLoading } = useGlobalStats();
  const { leaderboard: profitLeaderboard, loading: leaderLoading } = useLeaderboard('profit', 10);

  const [timeRange, setTimeRange] = useState<'7d' | '30d' | '90d' | 'all'>('30d');
  const [plData, setPlData] = useState<any[]>([]);
  const [volumeData, setVolumeData] = useState<any[]>([]);
  const [winRateData, setWinRateData] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (account) {
      loadChartData();
    }
  }, [account, timeRange]);

  const loadChartData = async () => {
    if (!account) return;

    setLoading(true);
    try {
      const res = await fetch(
        `${API_URL}/api/analytics/charts?address=${account.address}&range=${timeRange}`
      );
      if (res.ok) {
        const data = await res.json();
        setPlData(data.profitLoss || []);
        setVolumeData(data.volume || []);
        setWinRateData(data.winRate || []);
      }
    } catch (error) {
      console.error('Error loading chart data:', error);
    } finally {
      setLoading(false);
    }
  };

  const exportToCSV = () => {
    if (!userStats) return;

    const csvData = [
      ['Metric', 'Value'],
      ['Total Profit/Loss', `${(userStats.totalProfit || 0) / 1_000_000_000} SUI`],
      ['Win Rate', `${userStats.winRate || 0}%`],
      ['Total Volume', `${(userStats.totalVolume || 0) / 1_000_000_000} SUI`],
      ['Total Trades', userStats.totalTrades || 0],
      ['Markets Traded', userStats.marketsTraded || 0],
      ['Markets Won', userStats.marketsWon || 0],
      ['Markets Lost', userStats.marketsLost || 0],
    ];

    const csvContent = csvData.map(row => row.join(',')).join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `analytics-${new Date().toISOString().split('T')[0]}.csv`;
    a.click();

    toast({
      title: 'CSV Exported',
      description: 'Your analytics data has been downloaded',
    });
  };

  if (!account) {
    return (
      <main className="min-h-screen p-4 md:p-8 lg:ml-64 pb-20 lg:pb-8">
        <div className="max-w-7xl mx-auto">
          <Card className="glassmorphic">
            <CardContent className="text-center py-12">
              <Wallet className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
              <p className="text-muted-foreground">
                Connect your wallet to view your analytics
              </p>
            </CardContent>
          </Card>
        </div>
      </main>
    );
  }

  const formatSUI = (amount: number) => {
    return (amount / 1_000_000_000).toFixed(4);
  };

  const formatPercent = (value: number) => {
    return value.toFixed(2);
  };

  // Prepare chart data
  const profitLossChartData = {
    labels: plData.map(d => d.date),
    datasets: [
      {
        label: 'Profit/Loss (SUI)',
        data: plData.map(d => d.value / 1_000_000_000),
        borderColor: 'rgb(34, 197, 94)',
        backgroundColor: 'rgba(34, 197, 94, 0.1)',
        fill: true,
        tension: 0.4,
      },
    ],
  };

  const volumeChartData = {
    labels: volumeData.map(d => d.date),
    datasets: [
      {
        label: 'Trading Volume (SUI)',
        data: volumeData.map(d => d.value / 1_000_000_000),
        backgroundColor: 'rgba(99, 102, 241, 0.8)',
        borderColor: 'rgb(99, 102, 241)',
        borderWidth: 1,
      },
    ],
  };

  const winRateChartData = {
    labels: winRateData.map(d => d.date),
    datasets: [
      {
        label: 'Win Rate (%)',
        data: winRateData.map(d => d.value),
        borderColor: 'rgb(168, 85, 247)',
        backgroundColor: 'rgba(168, 85, 247, 0.1)',
        fill: true,
        tension: 0.4,
      },
    ],
  };

  const categoryChartData = userStats?.categoryBreakdown ? {
    labels: userStats.categoryBreakdown.map(c => {
      const cat = MARKET_CATEGORIES.find(mc => mc.id === c.category);
      return cat?.label || c.category;
    }),
    datasets: [
      {
        label: 'Profit/Loss by Category (SUI)',
        data: userStats.categoryBreakdown.map(c => c.profit / 1_000_000_000),
        backgroundColor: [
          'rgba(99, 102, 241, 0.8)',
          'rgba(34, 197, 94, 0.8)',
          'rgba(251, 146, 60, 0.8)',
          'rgba(168, 85, 247, 0.8)',
          'rgba(236, 72, 153, 0.8)',
          'rgba(59, 130, 246, 0.8)',
        ],
        borderWidth: 0,
      },
    ],
  } : null;

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        display: true,
        position: 'top' as const,
      },
      tooltip: {
        mode: 'index' as const,
        intersect: false,
      },
    },
    scales: {
      y: {
        beginAtZero: true,
      },
    },
  };

  return (
    <main className="min-h-screen p-4 md:p-8 lg:ml-64 pb-20 lg:pb-8">
      <div className="max-w-7xl mx-auto space-y-8">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex items-center justify-between"
        >
          <div>
            <h1 className="text-3xl font-bold gradient-text-animated mb-2">Analytics Dashboard</h1>
            <p className="text-muted-foreground">
              Track your trading performance and compare with other traders
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Select value={timeRange} onValueChange={(v: any) => setTimeRange(v)}>
              <SelectTrigger className="w-[140px]">
                <Calendar className="h-4 w-4 mr-2" />
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="7d">Last 7 days</SelectItem>
                <SelectItem value="30d">Last 30 days</SelectItem>
                <SelectItem value="90d">Last 90 days</SelectItem>
                <SelectItem value="all">All time</SelectItem>
              </SelectContent>
            </Select>
            <Button onClick={exportToCSV} variant="outline" className="gap-2">
              <Download className="h-4 w-4" />
              Export CSV
            </Button>
          </div>
        </motion.div>

        {/* Global Stats */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
        >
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
                    <div className="text-2xl font-bold font-data">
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
                    <div className="text-2xl font-bold font-data">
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
                  <div className="text-2xl font-bold font-data">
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
                  <div className="text-2xl font-bold font-data">
                    {globalStats?.users || 0}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </motion.div>

        {/* User Stats */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
        >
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
                    className={`text-2xl font-bold font-data ${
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
                  <div className="text-2xl font-bold font-data">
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
                  <div className="text-2xl font-bold font-data">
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
                  <div className="text-2xl font-bold font-data">
                    {userStats?.marketsTraded || 0}
                  </div>
                </CardContent>
              </Card>
            </div>
          )}
        </motion.div>

        {/* Charts */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
        >
          <h2 className="text-xl font-semibold mb-4 flex items-center gap-2">
            <LineChart className="h-5 w-5" />
            Performance Charts
          </h2>
          <Tabs defaultValue="pl" className="space-y-4">
            <TabsList className="grid w-full grid-cols-4">
              <TabsTrigger value="pl">Profit/Loss</TabsTrigger>
              <TabsTrigger value="volume">Volume</TabsTrigger>
              <TabsTrigger value="winrate">Win Rate</TabsTrigger>
              <TabsTrigger value="categories">Categories</TabsTrigger>
            </TabsList>

            <TabsContent value="pl">
              <Card className="glassmorphic">
                <CardHeader>
                  <CardTitle>Profit/Loss Over Time</CardTitle>
                </CardHeader>
                <CardContent>
                  {loading ? (
                    <div className="flex justify-center items-center h-[300px]">
                      <Spinner />
                    </div>
                  ) : plData.length > 0 ? (
                    <div className="h-[300px]">
                      <Line data={profitLossChartData} options={chartOptions} />
                    </div>
                  ) : (
                    <div className="flex flex-col items-center justify-center h-[300px] text-muted-foreground">
                      <LineChart className="h-12 w-12 mb-2" />
                      <p>No profit/loss data available for this time range</p>
                    </div>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="volume">
              <Card className="glassmorphic">
                <CardHeader>
                  <CardTitle>Trading Volume Over Time</CardTitle>
                </CardHeader>
                <CardContent>
                  {loading ? (
                    <div className="flex justify-center items-center h-[300px]">
                      <Spinner />
                    </div>
                  ) : volumeData.length > 0 ? (
                    <div className="h-[300px]">
                      <Bar data={volumeChartData} options={chartOptions} />
                    </div>
                  ) : (
                    <div className="flex flex-col items-center justify-center h-[300px] text-muted-foreground">
                      <BarChart3 className="h-12 w-12 mb-2" />
                      <p>No volume data available for this time range</p>
                    </div>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="winrate">
              <Card className="glassmorphic">
                <CardHeader>
                  <CardTitle>Win Rate Trend</CardTitle>
                </CardHeader>
                <CardContent>
                  {loading ? (
                    <div className="flex justify-center items-center h-[300px]">
                      <Spinner />
                    </div>
                  ) : winRateData.length > 0 ? (
                    <div className="h-[300px]">
                      <Line data={winRateChartData} options={chartOptions} />
                    </div>
                  ) : (
                    <div className="flex flex-col items-center justify-center h-[300px] text-muted-foreground">
                      <Trophy className="h-12 w-12 mb-2" />
                      <p>No win rate data available for this time range</p>
                    </div>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="categories">
              <Card className="glassmorphic">
                <CardHeader>
                  <CardTitle>Performance by Category</CardTitle>
                </CardHeader>
                <CardContent>
                  {categoryChartData ? (
                    <div className="h-[300px]">
                      <Pie data={categoryChartData} options={{ ...chartOptions, scales: undefined }} />
                    </div>
                  ) : (
                    <div className="flex flex-col items-center justify-center h-[300px] text-muted-foreground">
                      <PieChart className="h-12 w-12 mb-2" />
                      <p>No category data available</p>
                    </div>
                  )}
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </motion.div>

        {/* Category Breakdown */}
        {userStats && userStats.categoryBreakdown.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.4 }}
          >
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
                      <motion.div
                        key={cat.category}
                        initial={{ opacity: 0, x: -20 }}
                        animate={{ opacity: 1, x: 0 }}
                        className="flex items-center justify-between p-4 rounded-lg bg-muted/30 hover:bg-muted/50 transition-colors"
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
                      </motion.div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          </motion.div>
        )}

        {/* Leaderboard */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.5 }}
        >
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
                    <motion.div
                      key={entry.userAddress}
                      initial={{ opacity: 0, x: -20 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: index * 0.05 }}
                      className={`flex items-center justify-between p-4 rounded-lg transition-all ${
                        entry.userAddress === account.address
                          ? 'bg-primary/10 border border-primary/50'
                          : 'bg-muted/30 hover:bg-muted/50'
                      }`}
                    >
                      <div className="flex items-center gap-4">
                        <div
                          className={`flex items-center justify-center w-8 h-8 rounded-full font-bold ${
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
                          <p className="font-mono text-sm font-semibold">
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
                    </motion.div>
                  ))}
                </div>
              ) : (
                <p className="text-center text-muted-foreground py-8">
                  No leaderboard data available yet
                </p>
              )}
            </CardContent>
          </Card>
        </motion.div>
      </div>
    </main>
  );
}
