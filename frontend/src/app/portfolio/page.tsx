'use client';

import { useCurrentAccount } from '@mysten/dapp-kit';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { LoadingState } from '@/components/ui/loading-state';
import { ErrorState } from '@/components/ui/error-state';
import { Spinner } from '@/components/ui/spinner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  TrendingUp,
  TrendingDown,
  Wallet,
  Activity,
  BarChart3,
  RefreshCw,
} from 'lucide-react';
import { usePortfolio, PortfolioPosition } from '@/hooks/usePortfolio';
import Link from 'next/link';
import { useState } from 'react';
import { motion } from 'framer-motion';

// Format number with commas and 3 decimal places
function formatNumber(num: number): string {
  return num.toLocaleString('en-US', {
    minimumFractionDigits: 3,
    maximumFractionDigits: 3,
  });
}

export default function PortfolioPage() {
  const account = useCurrentAccount();
  const { positions, summary, loading, error, refetch } = usePortfolio(account?.address || null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const activePositions = positions.filter((p) => p.marketStatus === 'active');
  const resolvedPositions = positions.filter((p) => p.marketStatus === 'resolved');
  const totalValue = summary?.currentValue || 0;

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await refetch();
    setIsRefreshing(false);
  };

  if (!account) {
    return (
      <>
        <Card className="">
          <CardContent className="text-center py-12">
            <Wallet className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
            <p className="text-muted-foreground mb-4">
              Please connect your wallet to view your portfolio
            </p>
          </CardContent>
        </Card>
      </>
    );
  }

  return (
    <>

        {loading ? (
          <LoadingState message="Loading your portfolio..." size="lg" />
        ) : error ? (
          <ErrorState
            title="Failed to Load Portfolio"
            message={error}
            onRetry={handleRefresh}
            type="error"
          />
        ) : positions.length === 0 ? (
          <Card className="">
            <CardContent className="text-center py-12">
              <Activity className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
              <h3 className="text-lg font-semibold mb-2">No Positions Yet</h3>
              <p className="text-muted-foreground mb-4">
                Start trading on prediction markets to build your portfolio
              </p>
              <Link href="/lmsr">
                <Button>Browse Markets</Button>
              </Link>
            </CardContent>
          </Card>
        ) : (
          <>
            {/* Refresh Button */}
            {positions.length > 0 && (
              <div className="flex justify-end mb-6">
                <Button
                  onClick={handleRefresh}
                  disabled={isRefreshing}
                  variant="outline"
                  size="sm"
                >
                  {isRefreshing ? (
                    <>
                      <Spinner size="sm" className="mr-2" />
                      Refreshing...
                    </>
                  ) : (
                    <>
                      <RefreshCw className="h-4 w-4 mr-2" />
                      Refresh Positions
                    </>
                  )}
                </Button>
              </div>
            )}

            {/* Active Positions Summary */}
            {activePositions.length > 0 && (() => {
              const activeValue = activePositions.reduce((sum, p) => sum + p.currentValue, 0);
              const activeInvested = activePositions.reduce((sum, p) => sum + p.totalCost, 0);
              const activePnL = activePositions.reduce((sum, p) => sum + p.unrealizedPnL, 0);

              return (
                <>
                  <div className="grid gap-4 md:grid-cols-3 mb-6">
                    {[
                      {
                        title: 'Active Value',
                        value: `${formatNumber(activeValue)} SUI`,
                        subtitle: 'Current value of active positions',
                        icon: Wallet,
                        trend: activeValue > 0 ? 'up' : undefined,
                      },
                      {
                        title: 'Active Invested',
                        value: `${formatNumber(activeInvested)} SUI`,
                        subtitle: 'Capital in active positions',
                        icon: TrendingUp,
                      },
                      {
                        title: 'Active P/L',
                        value: `${activePnL >= 0 ? '+' : ''}${formatNumber(activePnL)} SUI`,
                        subtitle: 'Unrealized profit/loss',
                        icon: activePnL >= 0 ? TrendingUp : TrendingDown,
                        trend: activePnL >= 0 ? 'up' : 'down',
                        color: activePnL >= 0 ? 'text-green-400' : 'text-red-400',
                      },
                    ].map((stat, index) => {
                      const Icon = stat.icon;
                      return (
                        <motion.div
                          key={stat.title}
                          initial={{ opacity: 0, y: 20 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{
                            duration: 0.4,
                            delay: index * 0.1,
                            ease: [0.22, 1, 0.36, 1] as any,
                          }}
                        >
                          <Card className="transition-shadow duration-300">
                            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                              <CardTitle className="text-sm font-medium">
                                {stat.title}
                              </CardTitle>
                              <Icon className="h-4 w-4 text-muted-foreground" />
                            </CardHeader>
                            <CardContent>
                              <div className={`text-2xl font-bold ${stat.color || ''}`}>
                                {stat.value}
                              </div>
                              <p className="text-xs text-muted-foreground mt-1">
                                {stat.subtitle}
                              </p>
                            </CardContent>
                          </Card>
                        </motion.div>
                      );
                    })}
                  </div>
                </>
              );
            })()}

            {/* Active Positions */}
            {activePositions.length > 0 && (() => {
              // Group positions by marketId to show YES and NO together
              const positionsByMarket = new Map<string, PortfolioPosition[]>();
              activePositions.forEach(pos => {
                const existing = positionsByMarket.get(pos.marketId) || [];
                existing.push(pos);
                positionsByMarket.set(pos.marketId, existing);
              });

              return (
                <div className="mb-8">
                  <h2 className="text-2xl font-bold mb-4">Active Positions</h2>
                  <div className="grid gap-4">
                    {Array.from(positionsByMarket.entries()).map(([marketId, marketPositions]) => {
                      const firstPosition = marketPositions[0];
                      const yesPosition = marketPositions.find(p => p.position === 'YES');
                      const noPosition = marketPositions.find(p => p.position === 'NO');
                      const totalValue = marketPositions.reduce((sum, p) => sum + p.currentValue, 0);
                      const totalPnL = marketPositions.reduce((sum, p) => sum + p.unrealizedPnL, 0);
                      const avgPrice = yesPosition?.currentPrice || noPosition?.currentPrice || 0;

                      return (
                        <Card key={marketId} className="">
                          <CardContent className="p-6">
                            <div className="flex flex-col md:flex-row justify-between gap-4">
                              <div className="flex-1">
                                <Link
                                  href={`/graph/${marketId}`}
                                  className="text-lg font-semibold hover:text-blue-400 transition-colors block mb-3"
                                >
                                  {firstPosition.statement}
                                </Link>
                                <div className="flex flex-wrap gap-2 mb-3">
                                  {yesPosition && yesPosition.shares > 0 && (
                                    <Badge variant="secondary" className="bg-green-500/20 text-green-400">
                                      YES: {formatNumber(yesPosition.shares)} shares
                                    </Badge>
                                  )}
                                  {noPosition && noPosition.shares > 0 && (
                                    <Badge variant="secondary" className="bg-red-500/20 text-red-400">
                                      NO: {formatNumber(noPosition.shares)} shares
                                    </Badge>
                                  )}
                                </div>
                                <div className="text-sm text-muted-foreground space-y-1">
                                  <div>
                                    Value: <span className="text-foreground font-medium">{formatNumber(totalValue)} SUI</span>
                                  </div>
                                  <div>
                                    P/L: <span className={`font-medium ${totalPnL >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                                      {totalPnL >= 0 ? '+' : ''}{formatNumber(totalPnL)} SUI
                                    </span>
                                  </div>
                                </div>
                              </div>
                              <div className="flex flex-col items-end justify-between gap-2">
                                <div className="text-right">
                                  <p className="text-sm text-muted-foreground">
                                    Current Price
                                  </p>
                                  <p className="text-2xl font-bold">
                                    {(avgPrice * 100).toFixed(1)}%
                                  </p>
                                </div>
                                <Link href={`/graph/${marketId}`}>
                                  <Button variant="outline" size="sm">
                                    View Market
                                  </Button>
                                </Link>
                              </div>
                            </div>
                          </CardContent>
                        </Card>
                      );
                    })}
                  </div>
                </div>
              );
            })()}

            {/* Resolved Positions Summary - 3 boxes */}
            {resolvedPositions.length > 0 && (() => {
              const resolvedValue = resolvedPositions.reduce((sum, p) => sum + p.currentValue, 0);
              const resolvedInvested = resolvedPositions.reduce((sum, p) => sum + p.totalCost, 0);
              const resolvedPnL = resolvedPositions.reduce((sum, p) => sum + p.unrealizedPnL, 0);

              return (
                <div className="grid gap-4 md:grid-cols-3 mb-6 mt-8">
                  {[
                      {
                        title: 'Resolved Value',
                        value: `${formatNumber(resolvedValue)} SUI`,
                        subtitle: 'Final value of resolved positions',
                        icon: Wallet,
                        trend: resolvedValue > 0 ? 'up' : undefined,
                      },
                      {
                        title: 'Resolved Invested',
                        value: `${formatNumber(resolvedInvested)} SUI`,
                        subtitle: 'Capital in resolved markets',
                        icon: TrendingUp,
                      },
                      {
                        title: 'Resolved P/L',
                        value: `${resolvedPnL >= 0 ? '+' : ''}${formatNumber(resolvedPnL)} SUI`,
                        subtitle: 'Realized profit/loss',
                        icon: resolvedPnL >= 0 ? TrendingUp : TrendingDown,
                        trend: resolvedPnL >= 0 ? 'up' : 'down',
                        color: resolvedPnL >= 0 ? 'text-green-400' : 'text-red-400',
                      },
                  ].map((stat, index) => {
                    const Icon = stat.icon;
                    return (
                      <motion.div
                        key={stat.title}
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{
                          duration: 0.4,
                          delay: index * 0.1,
                          ease: [0.22, 1, 0.36, 1] as any,
                        }}
                      >
                        <Card className="transition-shadow duration-300 opacity-90">
                          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-sm font-medium">
                              {stat.title}
                            </CardTitle>
                            <Icon className="h-4 w-4 text-muted-foreground" />
                          </CardHeader>
                          <CardContent>
                            <div className={`text-2xl font-bold ${stat.color || ''}`}>
                              {stat.value}
                            </div>
                            <p className="text-xs text-muted-foreground mt-1">
                              {stat.subtitle}
                            </p>
                          </CardContent>
                        </Card>
                      </motion.div>
                    );
                  })}
                </div>
              );
            })()}

            {/* Resolved Positions */}
            {resolvedPositions.length > 0 && (() => {
              // Group positions by marketId
              const positionsByMarket = new Map<string, PortfolioPosition[]>();
              resolvedPositions.forEach(pos => {
                const existing = positionsByMarket.get(pos.marketId) || [];
                existing.push(pos);
                positionsByMarket.set(pos.marketId, existing);
              });

              return (
                <div className="mb-8">
                  <h2 className="text-2xl font-bold mb-4">Resolved Positions</h2>
                  <div className="grid gap-4">
                    {Array.from(positionsByMarket.entries()).map(([marketId, marketPositions]) => {
                      const firstPosition = marketPositions[0];
                      const yesPosition = marketPositions.find(p => p.position === 'YES');
                      const noPosition = marketPositions.find(p => p.position === 'NO');
                      const totalValue = marketPositions.reduce((sum, p) => sum + p.currentValue, 0);
                      const totalPnL = marketPositions.reduce((sum, p) => sum + p.unrealizedPnL, 0);
                      const avgPrice = yesPosition?.currentPrice || noPosition?.currentPrice || 0;

                      return (
                        <Card
                          key={marketId}
                          className="opacity-75"
                        >
                          <CardContent className="p-6">
                            <div className="flex flex-col md:flex-row justify-between gap-4">
                              <div className="flex-1">
                                <Link
                                  href={`/graph/${marketId}`}
                                  className="text-lg font-semibold hover:text-blue-400 transition-colors block mb-3"
                                >
                                  {firstPosition.statement}
                                </Link>
                                <div className="flex flex-wrap gap-2 mb-3">
                                  {yesPosition && yesPosition.shares > 0 && (
                                    <Badge variant="secondary" className="bg-green-500/20 text-green-400">
                                      YES: {formatNumber(yesPosition.shares)} shares
                                    </Badge>
                                  )}
                                  {noPosition && noPosition.shares > 0 && (
                                    <Badge variant="secondary" className="bg-red-500/20 text-red-400">
                                      NO: {formatNumber(noPosition.shares)} shares
                                    </Badge>
                                  )}
                                </div>
                                <div className="text-sm text-muted-foreground space-y-1">
                                  <div>
                                    Value: <span className="text-foreground font-medium">{formatNumber(totalValue)} SUI</span>
                                  </div>
                                  <div>
                                    P/L: <span className={`font-medium ${totalPnL >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                                      {totalPnL >= 0 ? '+' : ''}{formatNumber(totalPnL)} SUI
                                    </span>
                                  </div>
                                </div>
                              </div>
                              <div className="flex flex-col items-end justify-between gap-2">
                                <div className="text-right">
                                  <p className="text-sm text-muted-foreground">
                                    Final Price
                                  </p>
                                  <p className="text-2xl font-bold">
                                    {(avgPrice * 100).toFixed(1)}%
                                  </p>
                                </div>
                                <Link href={`/graph/${marketId}`}>
                                  <Button variant="outline" size="sm">
                                    View Market
                                  </Button>
                                </Link>
                              </div>
                            </div>
                          </CardContent>
                        </Card>
                      );
                    })}
                  </div>
                </div>
              );
            })()}

            {/* Empty State */}
            {positions.length === 0 && (
              <Card className="">
                <CardContent className="text-center py-12">
                  <Activity className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
                  <p className="text-muted-foreground mb-4">
                    You don&apos;t have any positions yet
                  </p>
                  <Link href="/lmsr">
                    <Button>Browse Markets</Button>
                  </Link>
                </CardContent>
              </Card>
            )}
          </>
        )}
    </>
  );
}
