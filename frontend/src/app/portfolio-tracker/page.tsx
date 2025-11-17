"use client";

import { useState, useEffect } from 'react';
import { useCurrentAccount } from '@mysten/dapp-kit';
import { motion } from 'framer-motion';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  TrendingUp,
  TrendingDown,
  Wallet,
  ArrowRight,
  RefreshCw,
  X,
  Eye,
  Activity,
  DollarSign,
  Target,
  PieChart,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useToast } from '@/hooks/use-toast';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4001';

interface Position {
  _id: string;
  marketId: string;
  statement: string;
  category?: string;
  position: 'YES' | 'NO';
  shares: number;
  avgEntryPrice: number;
  totalCost: number;
  currentPrice: number;
  currentValue: number;
  unrealizedPnL: number;
  marketStatus: 'active' | 'closed' | 'resolved';
  lastUpdated: string;
}

interface PortfolioSummary {
  totalPositions: number;
  totalInvested: number;
  currentValue: number;
  unrealizedPnL: number;
}

export default function PortfolioTracker() {
  const account = useCurrentAccount();
  const router = useRouter();
  const { toast } = useToast();

  const [positions, setPositions] = useState<Position[]>([]);
  const [summary, setSummary] = useState<PortfolioSummary>({
    totalPositions: 0,
    totalInvested: 0,
    currentValue: 0,
    unrealizedPnL: 0,
  });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadPortfolio = async () => {
    if (!account?.address) {
      setLoading(false);
      return;
    }

    try {
      setRefreshing(true);
      const res = await fetch(`${API_URL}/api/portfolio?address=${account.address}`);

      if (res.ok) {
        const data = await res.json();
        setPositions(data.positions || []);
        setSummary(data.summary || {
          totalPositions: 0,
          totalInvested: 0,
          currentValue: 0,
          unrealizedPnL: 0,
        });
      }
    } catch (error) {
      console.error('Error loading portfolio:', error);
      toast({
        title: 'Error',
        description: 'Failed to load portfolio',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadPortfolio();
    // Refresh every 30 seconds
    const interval = setInterval(loadPortfolio, 30000);
    return () => clearInterval(interval);
  }, [account?.address]);

  const formatCurrency = (value: number) => {
    return value.toFixed(2);
  };

  const formatPercentage = (value: number, invested: number) => {
    if (invested === 0) return '0.00';
    return ((value / invested) * 100).toFixed(2);
  };

  if (!account) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <Card className="glassmorphic max-w-md w-full">
          <CardContent className="pt-6 text-center">
            <Wallet className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
            <h3 className="text-lg font-semibold mb-2">Connect Your Wallet</h3>
            <p className="text-sm text-muted-foreground">
              Connect your wallet to view your portfolio
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen p-4 md:p-8 lg:ml-64">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-4xl font-bold gradient-text-animated mb-2">
              Portfolio Tracker
            </h1>
            <p className="text-muted-foreground">
              Track your active positions and real-time P/L
            </p>
          </div>
          <Button
            onClick={loadPortfolio}
            disabled={refreshing}
            size="icon"
            variant="outline"
            className="glassmorphic"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
          </Button>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
          >
            <Card className="glassmorphic">
              <CardContent className="pt-6">
                <div className="flex items-center justify-between mb-2">
                  <p className="text-sm text-muted-foreground">Positions</p>
                  <Target className="h-4 w-4 text-primary" />
                </div>
                <p className="text-3xl font-bold">{summary.totalPositions}</p>
              </CardContent>
            </Card>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
          >
            <Card className="glassmorphic">
              <CardContent className="pt-6">
                <div className="flex items-center justify-between mb-2">
                  <p className="text-sm text-muted-foreground">Total Invested</p>
                  <DollarSign className="h-4 w-4 text-blue-500" />
                </div>
                <p className="text-3xl font-bold font-data">
                  {formatCurrency(summary.totalInvested)} SUI
                </p>
              </CardContent>
            </Card>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
          >
            <Card className="glassmorphic">
              <CardContent className="pt-6">
                <div className="flex items-center justify-between mb-2">
                  <p className="text-sm text-muted-foreground">Current Value</p>
                  <PieChart className="h-4 w-4 text-green-500" />
                </div>
                <p className="text-3xl font-bold font-data">
                  {formatCurrency(summary.currentValue)} SUI
                </p>
              </CardContent>
            </Card>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.4 }}
          >
            <Card className={`glassmorphic ${summary.unrealizedPnL >= 0 ? 'border-green-500/20' : 'border-red-500/20'}`}>
              <CardContent className="pt-6">
                <div className="flex items-center justify-between mb-2">
                  <p className="text-sm text-muted-foreground">Unrealized P/L</p>
                  {summary.unrealizedPnL >= 0 ? (
                    <TrendingUp className="h-4 w-4 text-green-500" />
                  ) : (
                    <TrendingDown className="h-4 w-4 text-red-500" />
                  )}
                </div>
                <p className={`text-3xl font-bold font-data ${summary.unrealizedPnL >= 0 ? 'text-green-500' : 'text-red-500'}`}>
                  {summary.unrealizedPnL >= 0 ? '+' : ''}{formatCurrency(summary.unrealizedPnL)} SUI
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  {summary.unrealizedPnL >= 0 ? '+' : ''}{formatPercentage(summary.unrealizedPnL, summary.totalInvested)}%
                </p>
              </CardContent>
            </Card>
          </motion.div>
        </div>

        {/* Positions List */}
        <Card className="glassmorphic">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Activity className="h-5 w-5 text-primary" />
              Active Positions
            </CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="text-center py-12">
                <RefreshCw className="h-8 w-8 animate-spin mx-auto text-muted-foreground" />
                <p className="text-sm text-muted-foreground mt-4">Loading positions...</p>
              </div>
            ) : positions.length === 0 ? (
              <div className="text-center py-12">
                <Target className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                <h3 className="text-lg font-semibold mb-2">No Active Positions</h3>
                <p className="text-sm text-muted-foreground mb-6">
                  Start trading to build your portfolio
                </p>
                <Button onClick={() => router.push('/discover')}>
                  Discover Markets
                </Button>
              </div>
            ) : (
              <div className="space-y-4">
                {positions.map((position, idx) => (
                  <motion.div
                    key={position._id}
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: idx * 0.05 }}
                    className="p-4 rounded-lg border border-border/50 hover:border-primary/30 transition-all group"
                  >
                    <div className="flex items-start justify-between gap-4">
                      {/* Left: Market Info */}
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-2">
                          <Badge variant={position.position === 'YES' ? 'default' : 'secondary'}>
                            {position.position}
                          </Badge>
                          {position.category && (
                            <Badge variant="outline" className="text-xs">
                              {position.category}
                            </Badge>
                          )}
                        </div>
                        <h4 className="font-semibold mb-2 group-hover:text-primary transition-colors">
                          {position.statement}
                        </h4>
                        <div className="flex items-center gap-4 text-sm text-muted-foreground">
                          <span>{position.shares.toFixed(2)} shares</span>
                          <span>•</span>
                          <span>Avg: {formatCurrency(position.avgEntryPrice)} SUI</span>
                          <span>•</span>
                          <span>Current: {formatCurrency(position.currentPrice)} SUI</span>
                        </div>
                      </div>

                      {/* Right: P/L and Actions */}
                      <div className="text-right space-y-2">
                        <div>
                          <p className="text-sm text-muted-foreground mb-1">P/L</p>
                          <p className={`text-2xl font-bold font-data ${position.unrealizedPnL >= 0 ? 'text-green-500' : 'text-red-500'}`}>
                            {position.unrealizedPnL >= 0 ? '+' : ''}{formatCurrency(position.unrealizedPnL)}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {position.unrealizedPnL >= 0 ? '+' : ''}{formatPercentage(position.unrealizedPnL, position.totalCost)}%
                          </p>
                        </div>
                        <div className="flex gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => router.push(`/graph/${position.marketId}`)}
                          >
                            <Eye className="h-4 w-4 mr-1" />
                            View
                          </Button>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
