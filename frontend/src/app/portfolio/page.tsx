'use client';

import { useCurrentAccount } from '@mysten/dapp-kit';
import { WalletButton } from '@/components/WalletButton';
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
import { useLMSRMarkets } from '@/hooks/useLMSRMarkets';
import { useUserPositions } from '@/hooks/useUserPositions';
import Link from 'next/link';
import { useState } from 'react';
import { motion } from 'framer-motion';

export default function PortfolioPage() {
  const account = useCurrentAccount();
  const { markets } = useLMSRMarkets();
  const { positions, loading, error, totalValue, refetch } = useUserPositions(markets);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const activePositions = positions.filter((p) => !p.isResolved);
  const resolvedPositions = positions.filter((p) => p.isResolved);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await refetch();
    setIsRefreshing(false);
  };

  if (!account) {
    return (
      <div className="min-h-screen p-4 md:p-8 lg:ml-64 pb-20 lg:pb-8">
        <div className="max-w-7xl mx-auto">
          <div className="flex justify-between items-center mb-8">
            <div>
              <h1 className="text-4xl md:text-5xl font-bold mb-2 bg-gradient-to-r from-blue-400 to-purple-600 bg-clip-text text-transparent">
                My Portfolio
              </h1>
              <p className="text-lg md:text-xl text-muted-foreground">
                Track your positions and performance
              </p>
            </div>
            <WalletButton />
          </div>
          <Card className="glassmorphic">
            <CardContent className="text-center py-12">
              <Wallet className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
              <p className="text-muted-foreground mb-4">
                Please connect your wallet to view your portfolio
              </p>
              <WalletButton />
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen p-4 md:p-8 lg:ml-64 pb-20 lg:pb-8">
      <div className="max-w-7xl mx-auto">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-8">
          <div>
            <h1 className="text-4xl md:text-5xl font-bold mb-2 bg-gradient-to-r from-blue-400 to-purple-600 bg-clip-text text-transparent">
              My Portfolio
            </h1>
            <p className="text-lg md:text-xl text-muted-foreground">
              Track your positions and performance
            </p>
          </div>
          <WalletButton />
        </div>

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
          <Card className="glassmorphic">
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
            {/* Summary Cards */}
            <div className="grid gap-4 md:grid-cols-4 mb-8">
              {[
                {
                  title: 'Total Value',
                  value: `${totalValue.toFixed(4)} SUI`,
                  subtitle: 'Current portfolio value',
                  icon: Wallet,
                  trend: totalValue > 0 ? 'up' : undefined,
                },
                {
                  title: 'Active Positions',
                  value: activePositions.length,
                  subtitle: 'Open markets',
                  icon: Activity,
                },
                {
                  title: 'Resolved',
                  value: resolvedPositions.length,
                  subtitle: 'Completed markets',
                  icon: BarChart3,
                },
                {
                  title: 'Total Markets',
                  value: positions.length,
                  subtitle: 'All time',
                  icon: TrendingUp,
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
                    <Card className="glassmorphic hover:shadow-lg transition-shadow duration-300">
                      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">
                          {stat.title}
                        </CardTitle>
                        <Icon className="h-4 w-4 text-muted-foreground" />
                      </CardHeader>
                      <CardContent>
                        <div className="text-2xl font-bold">{stat.value}</div>
                        <p className="text-xs text-muted-foreground mt-1">
                          {stat.subtitle}
                        </p>
                      </CardContent>
                    </Card>
                  </motion.div>
                );
              })}
            </div>

            {/* Refresh Button */}
            {positions.length > 0 && (
              <div className="flex justify-end mb-4">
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

            {/* Active Positions */}
            {activePositions.length > 0 && (
              <div className="mb-8">
                <h2 className="text-2xl font-bold mb-4">Active Positions</h2>
                <div className="grid gap-4">
                  {activePositions.map((position) => (
                    <Card key={position.marketId} className="glassmorphic">
                      <CardContent className="p-6">
                        <div className="flex flex-col md:flex-row justify-between gap-4">
                          <div className="flex-1">
                            <Link
                              href={`/graph/${position.marketId}`}
                              className="text-lg font-semibold hover:text-blue-400 transition-colors block mb-3"
                            >
                              {position.statement}
                            </Link>
                            <div className="flex flex-wrap gap-2 mb-3">
                              {position.yesShares > 0 && (
                                <Badge variant="secondary" className="bg-green-500/20 text-green-400">
                                  YES: {position.yesShares.toFixed(4)} shares
                                </Badge>
                              )}
                              {position.noShares > 0 && (
                                <Badge variant="secondary" className="bg-red-500/20 text-red-400">
                                  NO: {position.noShares.toFixed(4)} shares
                                </Badge>
                              )}
                            </div>
                            <div className="text-sm text-muted-foreground">
                              Estimated Value: <span className="text-foreground font-medium">{position.estimatedValue.toFixed(4)} SUI</span>
                            </div>
                          </div>
                          <div className="flex flex-col items-end justify-between gap-2">
                            <div className="text-right">
                              <p className="text-sm text-muted-foreground">
                                Current Odds
                              </p>
                              <p className="text-2xl font-bold">
                                {(position.currentProbabilityYes / 100).toFixed(1)}%
                              </p>
                            </div>
                            <Link href={`/graph/${position.marketId}`}>
                              <Button variant="outline" size="sm">
                                View Market
                              </Button>
                            </Link>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </div>
            )}

            {/* Resolved Positions */}
            {resolvedPositions.length > 0 && (
              <div className="mb-8">
                <h2 className="text-2xl font-bold mb-4">Resolved Positions</h2>
                <div className="grid gap-4">
                  {resolvedPositions.map((position) => (
                    <Card
                      key={position.marketId}
                      className="glassmorphic opacity-75"
                    >
                      <CardContent className="p-6">
                        <div className="flex flex-col md:flex-row justify-between gap-4">
                          <div className="flex-1">
                            <Link
                              href={`/graph/${position.marketId}`}
                              className="text-lg font-semibold hover:text-blue-400 transition-colors"
                            >
                              {position.statement}
                            </Link>
                            <div className="flex gap-2 mt-2">
                              <Badge
                                variant={
                                  position.outcome ? 'default' : 'secondary'
                                }
                              >
                                Resolved: {position.outcome ? 'YES' : 'NO'}
                              </Badge>
                            </div>
                          </div>
                          <div className="flex flex-col items-end justify-between">
                            <div className="text-right">
                              <p className="text-sm text-muted-foreground">
                                Final Result
                              </p>
                              <p className="text-2xl font-bold">
                                {position.outcome ? 'YES' : 'NO'}
                              </p>
                            </div>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </div>
            )}

            {/* Empty State */}
            {positions.length === 0 && (
              <Card className="glassmorphic">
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
      </div>
    </div>
  );
}
