'use client';

import { useEffect, useState } from 'react';
import { useCurrentAccount } from '@mysten/dapp-kit';
import { WalletButton } from '@/components/WalletButton';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { LoadingState } from '@/components/ui/loading-state';
import { ErrorState } from '@/components/ui/error-state';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import { TrendingUp, TrendingDown, DollarSign, Wallet } from 'lucide-react';
import { motion } from 'framer-motion';
import { withRetry, formatErrorMessage } from '@/lib/utils';

interface EarningsData {
  address: string;
  totalCost: number;
  totalEarnings: number;
  netProfit: number;
  earningsHistory: Array<{
    timestamp: number;
    marketId: string;
    statement: string;
    cost: number;
    earnings: number;
    net: number;
    cumulative: number;
  }>;
  totalTrades: number;
}

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4001';

export default function EarningsPage() {
  const account = useCurrentAccount();
  const [earningsData, setEarningsData] = useState<EarningsData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!account) {
      setEarningsData(null);
      return;
    }

    async function fetchEarnings() {
      if (!account) return;
      setLoading(true);
      setError(null);
      try {
        const response = await withRetry(
          () => fetch(`${API_URL}/api/users/${account.address}/earnings`),
          {
            maxAttempts: 3,
            delayMs: 1000,
            exponentialBackoff: true,
          }
        );
        if (!response.ok) {
          throw new Error('Failed to fetch earnings');
        }
        const data = await response.json();
        setEarningsData(data);
      } catch (err) {
        console.error('Error fetching earnings:', err);
        setError(formatErrorMessage(err));
      } finally {
        setLoading(false);
      }
    }

    fetchEarnings();
    // Refresh every 30 seconds
    const interval = setInterval(fetchEarnings, 30000);
    return () => clearInterval(interval);
  }, [account]);

  if (!account) {
    return (
      <div className="min-h-screen p-4 md:p-8 lg:ml-64 pb-20 lg:pb-8">
        <div className="max-w-7xl mx-auto">
          <div className="flex justify-between items-center mb-8">
            <div>
              <h1 className="text-5xl font-bold mb-2 bg-gradient-to-r from-blue-400 to-purple-600 bg-clip-text text-transparent">
                My Earnings
              </h1>
              <p className="text-xl text-muted-foreground">
                Track your wins and losses
              </p>
            </div>
            <WalletButton />
          </div>
          <Card className="glassmorphic">
            <CardContent className="text-center py-12">
              <Wallet className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
              <p className="text-muted-foreground mb-4">
                Please connect your wallet to view your earnings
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
        <div className="flex justify-between items-center mb-8">
          <div>
            <h1 className="text-5xl font-bold mb-2 bg-gradient-to-r from-blue-400 to-purple-600 bg-clip-text text-transparent">
              My Earnings
            </h1>
            <p className="text-xl text-muted-foreground">
              Track your wins and losses
            </p>
          </div>
          <WalletButton />
        </div>

        {loading ? (
          <LoadingState message="Loading your earnings data..." size="lg" />
        ) : error ? (
          <ErrorState
            title="Failed to Load Earnings"
            message={error}
            onRetry={() => window.location.reload()}
            type={error.includes('network') ? 'network' : 'error'}
          />
        ) : earningsData ? (
          <>
            {/* Summary Cards */}
            <div className="grid gap-6 md:grid-cols-3 mb-8">
              {[
                {
                  title: 'Total Invested',
                  value: `${earningsData.totalCost.toFixed(4)} SUI`,
                  subtitle: `Across ${earningsData.totalTrades} trades`,
                  icon: DollarSign,
                  iconClass: 'h-5 w-5',
                },
                {
                  title: 'Total Earnings',
                  value: `${earningsData.totalEarnings.toFixed(4)} SUI`,
                  subtitle: 'From resolved markets',
                  icon: TrendingUp,
                  iconClass: 'h-5 w-5 text-green-500',
                  valueClass: 'text-green-500',
                },
                {
                  title: 'Net Profit/Loss',
                  value: `${earningsData.netProfit >= 0 ? '+' : ''}${earningsData.netProfit.toFixed(4)} SUI`,
                  subtitle: earningsData.netProfit >= 0 ? 'Total profit' : 'Total loss',
                  icon: earningsData.netProfit >= 0 ? TrendingUp : TrendingDown,
                  iconClass: `h-5 w-5 ${earningsData.netProfit >= 0 ? 'text-green-500' : 'text-red-500'}`,
                  valueClass: earningsData.netProfit >= 0 ? 'text-green-500' : 'text-red-500',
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
                      <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                          <Icon className={stat.iconClass} />
                          {stat.title}
                        </CardTitle>
                      </CardHeader>
                      <CardContent>
                        <p className={`text-3xl font-bold ${stat.valueClass || ''}`}>
                          {stat.value}
                        </p>
                        <p className="text-sm text-muted-foreground mt-2">
                          {stat.subtitle}
                        </p>
                      </CardContent>
                    </Card>
                  </motion.div>
                );
              })}
            </div>


            {/* Earnings Graph */}
            {earningsData.earningsHistory.length > 0 && (
              <Card className="glassmorphic mb-8">
                <CardHeader>
                  <CardTitle>Earnings Over Time</CardTitle>
                  <CardDescription>
                    Cumulative profit/loss from all markets
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <ResponsiveContainer width="100%" height={400}>
                    <LineChart data={earningsData.earningsHistory}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                      <XAxis
                        dataKey="timestamp"
                        stroke="#9ca3af"
                        style={{ fontSize: '12px' }}
                        tickFormatter={(value) =>
                          new Date(value).toLocaleDateString()
                        }
                      />
                      <YAxis
                        stroke="#9ca3af"
                        style={{ fontSize: '12px' }}
                        tickFormatter={(value) => `${value.toFixed(2)} SUI`}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#1f2937',
                          border: '1px solid #374151',
                          borderRadius: '8px',
                        }}
                        labelStyle={{ color: '#f9fafb' }}
                        formatter={(value: number) => [
                          `${value.toFixed(4)} SUI`,
                          '',
                        ]}
                        labelFormatter={(value) =>
                          new Date(value).toLocaleString()
                        }
                      />
                      <Legend />
                      <Line
                        type="monotone"
                        dataKey="cumulative"
                        stroke="#10b981"
                        strokeWidth={2}
                        name="Cumulative P/L"
                        dot={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>
            )}

            {/* Earnings History Table */}
            {earningsData.earningsHistory.length > 0 && (
              <Card className="glassmorphic">
                <CardHeader>
                  <CardTitle>Market History</CardTitle>
                  <CardDescription>
                    Detailed breakdown by market
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead>
                        <tr className="border-b border-gray-800">
                          <th className="text-left py-3 px-4 text-sm font-medium text-gray-400">
                            Market
                          </th>
                          <th className="text-right py-3 px-4 text-sm font-medium text-gray-400">
                            Cost
                          </th>
                          <th className="text-right py-3 px-4 text-sm font-medium text-gray-400">
                            Earnings
                          </th>
                          <th className="text-right py-3 px-4 text-sm font-medium text-gray-400">
                            Net
                          </th>
                          <th className="text-right py-3 px-4 text-sm font-medium text-gray-400">
                            Cumulative
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {earningsData.earningsHistory.map((entry, index) => (
                          <tr
                            key={`${entry.marketId}-${index}`}
                            className="border-b border-gray-800/50 hover:bg-gray-800/30"
                          >
                            <td className="py-3 px-4">
                              <div className="max-w-md truncate">
                                {entry.statement}
                              </div>
                              <div className="text-xs text-muted-foreground mt-1">
                                {new Date(entry.timestamp).toLocaleDateString()}
                              </div>
                            </td>
                            <td className="text-right py-3 px-4">
                              {entry.cost.toFixed(4)} SUI
                            </td>
                            <td className="text-right py-3 px-4 text-green-500">
                              {entry.earnings > 0
                                ? `+${entry.earnings.toFixed(4)} SUI`
                                : '-'}
                            </td>
                            <td
                              className={`text-right py-3 px-4 ${
                                entry.net >= 0
                                  ? 'text-green-500'
                                  : 'text-red-500'
                              }`}
                            >
                              {entry.net >= 0 ? '+' : ''}
                              {entry.net.toFixed(4)} SUI
                            </td>
                            <td
                              className={`text-right py-3 px-4 ${
                                entry.cumulative >= 0
                                  ? 'text-green-500'
                                  : 'text-red-500'
                              }`}
                            >
                              {entry.cumulative >= 0 ? '+' : ''}
                              {entry.cumulative.toFixed(4)} SUI
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
            )}

            {earningsData.earningsHistory.length === 0 && (
              <Card className="glassmorphic">
                <CardContent className="text-center py-12">
                  <p className="text-muted-foreground">
                    No trading history yet. Start trading to see your earnings!
                  </p>
                </CardContent>
              </Card>
            )}
          </>
        ) : null}
      </div>
    </div>
  );
}



