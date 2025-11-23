"use client";

import React, { useState, useEffect } from "react";
import { useCurrentAccount } from "@mysten/dapp-kit";
import { AdminNav } from "@/components/AdminNav";
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import {
  TrendingUp,
  TrendingDown,
  DollarSign,
  Activity,
  AlertTriangle,
  CheckCircle,
  BarChart3,
  Wallet,
  Award,
  Clock,
} from "lucide-react";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4001";

interface LiquidityProvision {
  marketId: string;
  marketStatement?: string;
  amount: number;
  providedAt: Date;
  currentValue: number;
  profitLoss: number;
  isWithdrawn: boolean;
  withdrawnAt?: Date;
}

interface TradingFee {
  marketId: string;
  feeAmount: number;
  collectedAt: Date;
  transactionDigest: string;
}

interface MonthlyStats {
  month: string;
  liquidityProvided: number;
  feesGenerated: number;
  marketsCreated: number;
  profitLoss: number;
}

interface RiskMetrics {
  maxDrawdown: number;
  sharpeRatio: number;
  winRate: number;
  currentDrawdown: number;
  consecutiveWins: number;
  consecutiveLosses: number;
}

interface OracleStats {
  totalResolutions: number;
  correctResolutions: number;
  accuracyRate: number;
  averageResponseTime: number;
  totalFeesEarned: number;
}

interface AdminMetrics {
  adminAddress: string;
  adminName: string;
  role: string;
  totalLiquidityProvided: number;
  activeLiquidity: number;
  liquidityProvisions: LiquidityProvision[];
  totalProfitLoss: number;
  realizedProfitLoss: number;
  unrealizedProfitLoss: number;
  totalFeesGenerated: number;
  feesCollectedThisMonth: number;
  feesCollectedThisYear: number;
  tradingFees: TradingFee[];
  marketsCreated: number;
  activeMarkets: number;
  resolvedMarkets: number;
  totalVolumeGenerated: number;
  monthlyStats: MonthlyStats[];
  riskMetrics: RiskMetrics;
  oracleStats: OracleStats;
}

const COLORS = ["#3b82f6", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6"];

export default function AdminDashboard() {
  const account = useCurrentAccount();
  const [metrics, setMetrics] = useState<AdminMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedTab, setSelectedTab] = useState<
    "overview" | "liquidity" | "fees" | "markets" | "oracle" | "risk"
  >("overview");

  useEffect(() => {
    if (account?.address) {
      fetchMetrics();
    }
  }, [account]);

  const fetchMetrics = async () => {
    try {
      setLoading(true);
      const res = await fetch(
        `${API_URL}/api/admin-metrics/${account?.address}`
      );

      if (!res.ok) {
        throw new Error("Failed to fetch admin metrics");
      }

      const data = await res.json();
      setMetrics(data.metrics);
    } catch (err: any) {
      setError(err.message || "Failed to load admin metrics");
    } finally {
      setLoading(false);
    }
  };

  if (!account) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-900 via-purple-900 to-black flex items-center justify-center">
        <div className="bg-white/10 backdrop-blur-lg border border-white/20 rounded-2xl p-8 max-w-md w-full">
          <h2 className="text-2xl font-bold text-white mb-4">Connect Wallet</h2>
          <p className="text-gray-300">
            Please connect your wallet to access the admin dashboard.
          </p>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-900 via-purple-900 to-black flex items-center justify-center">
        <div className="bg-white/10 backdrop-blur-lg border border-white/20 rounded-2xl p-8">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-white mx-auto"></div>
          <p className="text-white mt-4">Loading dashboard...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-900 via-purple-900 to-black flex items-center justify-center">
        <div className="bg-red-500/10 backdrop-blur-lg border border-red-500/20 rounded-2xl p-8 max-w-md w-full">
          <h2 className="text-2xl font-bold text-red-400 mb-4">Error</h2>
          <p className="text-gray-300">{error}</p>
          <button
            onClick={fetchMetrics}
            className="mt-4 px-6 py-2 bg-red-500 text-white rounded-lg hover:bg-red-600 transition"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (!metrics) {
    return null;
  }

  const formatCurrency = (amount: number) => {
    return (amount / 1_000_000_000).toFixed(2);
  };

  const formatPercentage = (value: number) => {
    return value.toFixed(2) + "%";
  };

  // Calculate total ROI
  const totalROI =
    metrics.totalLiquidityProvided > 0
      ? (metrics.totalProfitLoss / metrics.totalLiquidityProvided) * 100
      : 0;

  // Prepare monthly chart data
  const monthlyChartData = metrics.monthlyStats
    .slice()
    .reverse()
    .map((stat) => ({
      month: stat.month,
      liquidity: stat.liquidityProvided / 1_000_000_000,
      fees: stat.feesGenerated / 1_000_000_000,
      profitLoss: stat.profitLoss / 1_000_000_000,
      markets: stat.marketsCreated,
    }));

  // Prepare liquidity distribution data
  const liquidityDistribution = [
    {
      name: "Active Liquidity",
      value: metrics.activeLiquidity / 1_000_000_000,
    },
    {
      name: "Withdrawn",
      value:
        (metrics.totalLiquidityProvided - metrics.activeLiquidity) /
        1_000_000_000,
    },
  ];

  // Prepare P/L distribution
  const plDistribution = [
    {
      name: "Realized P/L",
      value: Math.abs(metrics.realizedProfitLoss / 1_000_000_000),
      positive: metrics.realizedProfitLoss >= 0,
    },
    {
      name: "Unrealized P/L",
      value: Math.abs(metrics.unrealizedProfitLoss / 1_000_000_000),
      positive: metrics.unrealizedProfitLoss >= 0,
    },
  ];

  const StatCard = ({
    title,
    value,
    subtitle,
    icon: Icon,
    trend,
    color = "blue",
  }: {
    title: string;
    value: string | number;
    subtitle?: string;
    icon: any;
    trend?: "up" | "down" | "neutral";
    color?: string;
  }) => {
    const colorClasses = {
      blue: "from-blue-500/20 to-blue-600/20 border-blue-500/30",
      green: "from-green-500/20 to-green-600/20 border-green-500/30",
      red: "from-red-500/20 to-red-600/20 border-red-500/30",
      yellow: "from-yellow-500/20 to-yellow-600/20 border-yellow-500/30",
      purple: "from-purple-500/20 to-purple-600/20 border-purple-500/30",
    };

    return (
      <div
        className={`bg-gradient-to-br ${
          colorClasses[color as keyof typeof colorClasses]
        } backdrop-blur-lg border rounded-xl p-6`}
      >
        <div className="flex items-start justify-between mb-4">
          <div>
            <p className="text-gray-300 text-sm mb-1">{title}</p>
            <p className="text-white text-3xl font-bold">{value}</p>
          </div>
          <Icon className={`w-8 h-8 text-${color}-400`} />
        </div>
        {subtitle && <p className="text-gray-400 text-sm">{subtitle}</p>}
        {trend && (
          <div className="flex items-center mt-2">
            {trend === "up" && (
              <>
                <TrendingUp className="w-4 h-4 text-green-400 mr-1" />
                <span className="text-green-400 text-sm">Positive</span>
              </>
            )}
            {trend === "down" && (
              <>
                <TrendingDown className="w-4 h-4 text-red-400 mr-1" />
                <span className="text-red-400 text-sm">Negative</span>
              </>
            )}
            {trend === "neutral" && (
              <>
                <Activity className="w-4 h-4 text-gray-400 mr-1" />
                <span className="text-gray-400 text-sm">Stable</span>
              </>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-900 via-purple-900 to-black">
      <div className="container mx-auto px-4 py-8">
        {/* Admin Navigation */}
        <AdminNav />

        {/* Header */}
        <div className="mb-8">
          <h1 className="text-4xl font-bold text-white mb-2">
            Admin Dashboard
          </h1>
          <p className="text-gray-300">
            Welcome, {metrics.adminName} ({metrics.role})
          </p>
          <p className="text-gray-400 text-sm mt-1">
            {account.address.slice(0, 8)}...{account.address.slice(-6)}
          </p>
        </div>

        {/* Tab Navigation */}
        <div className="flex gap-2 mb-6 overflow-x-auto pb-2">
          {[
            { id: "overview", label: "Overview", icon: BarChart3 },
            { id: "liquidity", label: "Liquidity", icon: Wallet },
            { id: "fees", label: "Fees", icon: DollarSign },
            { id: "markets", label: "Markets", icon: Activity },
            { id: "oracle", label: "Oracle", icon: Award },
            { id: "risk", label: "Risk", icon: AlertTriangle },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setSelectedTab(tab.id as any)}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg transition whitespace-nowrap ${
                selectedTab === tab.id
                  ? "bg-blue-500 text-white"
                  : "bg-white/10 text-gray-300 hover:bg-white/20"
              }`}
            >
              <tab.icon className="w-4 h-4" />
              {tab.label}
            </button>
          ))}
        </div>

        {/* Overview Tab */}
        {selectedTab === "overview" && (
          <div className="space-y-6">
            {/* Quick Stats */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              <StatCard
                title="Total Liquidity Provided"
                value={`${formatCurrency(metrics.totalLiquidityProvided)} SUI`}
                subtitle={`Active: ${formatCurrency(
                  metrics.activeLiquidity
                )} SUI`}
                icon={Wallet}
                color="blue"
              />
              <StatCard
                title="Total P/L"
                value={`${
                  metrics.totalProfitLoss >= 0 ? "+" : ""
                }${formatCurrency(metrics.totalProfitLoss)} SUI`}
                subtitle={`ROI: ${totalROI.toFixed(2)}%`}
                icon={TrendingUp}
                trend={
                  metrics.totalProfitLoss > 0
                    ? "up"
                    : metrics.totalProfitLoss < 0
                    ? "down"
                    : "neutral"
                }
                color={metrics.totalProfitLoss >= 0 ? "green" : "red"}
              />
              <StatCard
                title="Total Fees Generated"
                value={`${formatCurrency(metrics.totalFeesGenerated)} SUI`}
                subtitle={`This month: ${formatCurrency(
                  metrics.feesCollectedThisMonth
                )} SUI`}
                icon={DollarSign}
                color="green"
              />
              <StatCard
                title="Markets Created"
                value={metrics.marketsCreated}
                subtitle={`Active: ${metrics.activeMarkets} | Resolved: ${metrics.resolvedMarkets}`}
                icon={Activity}
                color="purple"
              />
            </div>

            {/* Monthly Performance Chart */}
            <div className="bg-white/10 backdrop-blur-lg border border-white/20 rounded-2xl p-6">
              <h3 className="text-xl font-bold text-white mb-4">
                Monthly Performance
              </h3>
              <ResponsiveContainer width="100%" height={300}>
                <LineChart data={monthlyChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#ffffff20" />
                  <XAxis dataKey="month" stroke="#fff" />
                  <YAxis stroke="#fff" />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#1f2937",
                      border: "1px solid #374151",
                      borderRadius: "8px",
                    }}
                  />
                  <Legend />
                  <Line
                    type="monotone"
                    dataKey="fees"
                    stroke="#10b981"
                    strokeWidth={2}
                    name="Fees (SUI)"
                  />
                  <Line
                    type="monotone"
                    dataKey="profitLoss"
                    stroke="#3b82f6"
                    strokeWidth={2}
                    name="P/L (SUI)"
                  />
                  <Line
                    type="monotone"
                    dataKey="liquidity"
                    stroke="#f59e0b"
                    strokeWidth={2}
                    name="Liquidity (SUI)"
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>

            {/* Liquidity & P/L Distribution */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white/10 backdrop-blur-lg border border-white/20 rounded-2xl p-6">
                <h3 className="text-xl font-bold text-white mb-4">
                  Liquidity Distribution
                </h3>
                <ResponsiveContainer width="100%" height={250}>
                  <PieChart>
                    <Pie
                      data={liquidityDistribution}
                      cx="50%"
                      cy="50%"
                      labelLine={false}
                      label={({ name, value }) =>
                        `${name}: ${value.toFixed(2)} SUI`
                      }
                      outerRadius={80}
                      fill="#8884d8"
                      dataKey="value"
                    >
                      {liquidityDistribution.map((entry, index) => (
                        <Cell
                          key={`cell-${index}`}
                          fill={COLORS[index % COLORS.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="bg-white/10 backdrop-blur-lg border border-white/20 rounded-2xl p-6">
                <h3 className="text-xl font-bold text-white mb-4">
                  P/L Breakdown
                </h3>
                <div className="space-y-4">
                  <div>
                    <div className="flex justify-between items-center mb-2">
                      <span className="text-gray-300">Realized P/L</span>
                      <span
                        className={`font-bold ${
                          metrics.realizedProfitLoss >= 0
                            ? "text-green-400"
                            : "text-red-400"
                        }`}
                      >
                        {metrics.realizedProfitLoss >= 0 ? "+" : ""}
                        {formatCurrency(metrics.realizedProfitLoss)} SUI
                      </span>
                    </div>
                    <div className="w-full bg-gray-700 rounded-full h-2">
                      <div
                        className={`h-2 rounded-full ${
                          metrics.realizedProfitLoss >= 0
                            ? "bg-green-500"
                            : "bg-red-500"
                        }`}
                        style={{
                          width: `${Math.min(
                            100,
                            (Math.abs(metrics.realizedProfitLoss) /
                              metrics.totalLiquidityProvided) *
                              100
                          )}%`,
                        }}
                      ></div>
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between items-center mb-2">
                      <span className="text-gray-300">Unrealized P/L</span>
                      <span
                        className={`font-bold ${
                          metrics.unrealizedProfitLoss >= 0
                            ? "text-green-400"
                            : "text-red-400"
                        }`}
                      >
                        {metrics.unrealizedProfitLoss >= 0 ? "+" : ""}
                        {formatCurrency(metrics.unrealizedProfitLoss)} SUI
                      </span>
                    </div>
                    <div className="w-full bg-gray-700 rounded-full h-2">
                      <div
                        className={`h-2 rounded-full ${
                          metrics.unrealizedProfitLoss >= 0
                            ? "bg-green-500"
                            : "bg-red-500"
                        }`}
                        style={{
                          width: `${Math.min(
                            100,
                            (Math.abs(metrics.unrealizedProfitLoss) /
                              metrics.totalLiquidityProvided) *
                              100
                          )}%`,
                        }}
                      ></div>
                    </div>
                  </div>
                  <div className="pt-4 border-t border-white/20">
                    <div className="flex justify-between items-center">
                      <span className="text-white font-bold">Total P/L</span>
                      <span
                        className={`text-xl font-bold ${
                          metrics.totalProfitLoss >= 0
                            ? "text-green-400"
                            : "text-red-400"
                        }`}
                      >
                        {metrics.totalProfitLoss >= 0 ? "+" : ""}
                        {formatCurrency(metrics.totalProfitLoss)} SUI
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Liquidity Tab */}
        {selectedTab === "liquidity" && (
          <div className="space-y-6">
            {/* Liquidity Stats */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <StatCard
                title="Total Liquidity"
                value={`${formatCurrency(metrics.totalLiquidityProvided)} SUI`}
                subtitle="All-time provided"
                icon={Wallet}
                color="blue"
              />
              <StatCard
                title="Active Liquidity"
                value={`${formatCurrency(metrics.activeLiquidity)} SUI`}
                subtitle={`${(
                  (metrics.activeLiquidity / metrics.totalLiquidityProvided) *
                  100
                ).toFixed(1)}% of total`}
                icon={Activity}
                color="green"
              />
              <StatCard
                title="Total Provisions"
                value={metrics.liquidityProvisions.length}
                subtitle={`Active: ${
                  metrics.liquidityProvisions.filter((p) => !p.isWithdrawn)
                    .length
                }`}
                icon={BarChart3}
                color="purple"
              />
            </div>

            {/* Liquidity Provisions Table */}
            <div className="bg-white/10 backdrop-blur-lg border border-white/20 rounded-2xl p-6">
              <h3 className="text-xl font-bold text-white mb-4">
                Liquidity Provisions
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-white/20">
                      <th className="text-left text-gray-300 p-3">Market</th>
                      <th className="text-right text-gray-300 p-3">Amount</th>
                      <th className="text-right text-gray-300 p-3">
                        Current Value
                      </th>
                      <th className="text-right text-gray-300 p-3">P/L</th>
                      <th className="text-right text-gray-300 p-3">ROI</th>
                      <th className="text-center text-gray-300 p-3">Status</th>
                      <th className="text-right text-gray-300 p-3">Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {metrics.liquidityProvisions
                      .slice()
                      .reverse()
                      .map((provision, index) => {
                        const roi =
                          (provision.profitLoss / provision.amount) * 100;
                        return (
                          <tr
                            key={index}
                            className="border-b border-white/10 hover:bg-white/5"
                          >
                            <td className="p-3 text-white">
                              <div className="max-w-xs truncate">
                                {provision.marketStatement ||
                                  provision.marketId.slice(0, 12) + "..."}
                              </div>
                            </td>
                            <td className="p-3 text-right text-white">
                              {formatCurrency(provision.amount)} SUI
                            </td>
                            <td className="p-3 text-right text-white">
                              {formatCurrency(provision.currentValue)} SUI
                            </td>
                            <td
                              className={`p-3 text-right font-bold ${
                                provision.profitLoss >= 0
                                  ? "text-green-400"
                                  : "text-red-400"
                              }`}
                            >
                              {provision.profitLoss >= 0 ? "+" : ""}
                              {formatCurrency(provision.profitLoss)} SUI
                            </td>
                            <td
                              className={`p-3 text-right ${
                                roi >= 0 ? "text-green-400" : "text-red-400"
                              }`}
                            >
                              {roi >= 0 ? "+" : ""}
                              {roi.toFixed(2)}%
                            </td>
                            <td className="p-3 text-center">
                              {provision.isWithdrawn ? (
                                <span className="inline-flex items-center px-2 py-1 rounded-full text-xs bg-gray-500/20 text-gray-300">
                                  <CheckCircle className="w-3 h-3 mr-1" />
                                  Withdrawn
                                </span>
                              ) : (
                                <span className="inline-flex items-center px-2 py-1 rounded-full text-xs bg-green-500/20 text-green-300">
                                  <Activity className="w-3 h-3 mr-1" />
                                  Active
                                </span>
                              )}
                            </td>
                            <td className="p-3 text-right text-gray-400 text-sm">
                              {new Date(
                                provision.providedAt
                              ).toLocaleDateString()}
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* Fees Tab */}
        {selectedTab === "fees" && (
          <div className="space-y-6">
            {/* Fee Stats */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <StatCard
                title="Total Fees"
                value={`${formatCurrency(metrics.totalFeesGenerated)} SUI`}
                subtitle="All-time generated"
                icon={DollarSign}
                color="green"
              />
              <StatCard
                title="This Month"
                value={`${formatCurrency(metrics.feesCollectedThisMonth)} SUI`}
                subtitle="Current month"
                icon={TrendingUp}
                color="blue"
              />
              <StatCard
                title="This Year"
                value={`${formatCurrency(metrics.feesCollectedThisYear)} SUI`}
                subtitle="Current year"
                icon={BarChart3}
                color="purple"
              />
            </div>

            {/* Monthly Fees Chart */}
            <div className="bg-white/10 backdrop-blur-lg border border-white/20 rounded-2xl p-6">
              <h3 className="text-xl font-bold text-white mb-4">
                Monthly Fee Generation
              </h3>
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={monthlyChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#ffffff20" />
                  <XAxis dataKey="month" stroke="#fff" />
                  <YAxis stroke="#fff" />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#1f2937",
                      border: "1px solid #374151",
                      borderRadius: "8px",
                    }}
                  />
                  <Legend />
                  <Bar dataKey="fees" fill="#10b981" name="Fees (SUI)" />
                </BarChart>
              </ResponsiveContainer>
            </div>

            {/* Recent Fees Table */}
            <div className="bg-white/10 backdrop-blur-lg border border-white/20 rounded-2xl p-6">
              <h3 className="text-xl font-bold text-white mb-4">
                Recent Fee Collections
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-white/20">
                      <th className="text-left text-gray-300 p-3">Market</th>
                      <th className="text-right text-gray-300 p-3">Amount</th>
                      <th className="text-right text-gray-300 p-3">Date</th>
                      <th className="text-left text-gray-300 p-3">
                        Transaction
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {metrics.tradingFees
                      .slice()
                      .reverse()
                      .slice(0, 20)
                      .map((fee, index) => (
                        <tr
                          key={index}
                          className="border-b border-white/10 hover:bg-white/5"
                        >
                          <td className="p-3 text-white">
                            <div className="max-w-xs truncate">
                              {fee.marketId.slice(0, 12)}...
                            </div>
                          </td>
                          <td className="p-3 text-right text-green-400 font-bold">
                            +{formatCurrency(fee.feeAmount)} SUI
                          </td>
                          <td className="p-3 text-right text-gray-400">
                            {new Date(fee.collectedAt).toLocaleString()}
                          </td>
                          <td className="p-3 text-blue-400">
                            <a
                              href={`https://suiexplorer.com/txblock/${fee.transactionDigest}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="hover:underline"
                            >
                              {fee.transactionDigest.slice(0, 8)}...
                            </a>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* Markets Tab */}
        {selectedTab === "markets" && (
          <div className="space-y-6">
            {/* Market Stats */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
              <StatCard
                title="Markets Created"
                value={metrics.marketsCreated}
                subtitle="Total created"
                icon={Activity}
                color="blue"
              />
              <StatCard
                title="Active Markets"
                value={metrics.activeMarkets}
                subtitle="Currently active"
                icon={TrendingUp}
                color="green"
              />
              <StatCard
                title="Resolved Markets"
                value={metrics.resolvedMarkets}
                subtitle="Completed"
                icon={CheckCircle}
                color="purple"
              />
              <StatCard
                title="Total Volume"
                value={`${formatCurrency(metrics.totalVolumeGenerated)} SUI`}
                subtitle="Across all markets"
                icon={BarChart3}
                color="yellow"
              />
            </div>

            {/* Market Creation Trend */}
            <div className="bg-white/10 backdrop-blur-lg border border-white/20 rounded-2xl p-6">
              <h3 className="text-xl font-bold text-white mb-4">
                Market Creation Trend
              </h3>
              <ResponsiveContainer width="100%" height={300}>
                <AreaChart data={monthlyChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#ffffff20" />
                  <XAxis dataKey="month" stroke="#fff" />
                  <YAxis stroke="#fff" />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#1f2937",
                      border: "1px solid #374151",
                      borderRadius: "8px",
                    }}
                  />
                  <Legend />
                  <Area
                    type="monotone"
                    dataKey="markets"
                    stroke="#8b5cf6"
                    fill="#8b5cf6"
                    fillOpacity={0.3}
                    name="Markets Created"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>

            {/* Market Performance Metrics */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="bg-white/10 backdrop-blur-lg border border-white/20 rounded-2xl p-6">
                <h3 className="text-xl font-bold text-white mb-4">
                  Market Completion Rate
                </h3>
                <div className="flex items-center justify-center py-8">
                  <div className="text-center">
                    <div className="text-5xl font-bold text-white mb-2">
                      {metrics.marketsCreated > 0
                        ? (
                            (metrics.resolvedMarkets / metrics.marketsCreated) *
                            100
                          ).toFixed(1)
                        : 0}
                      %
                    </div>
                    <p className="text-gray-400">
                      {metrics.resolvedMarkets} of {metrics.marketsCreated}{" "}
                      markets resolved
                    </p>
                  </div>
                </div>
              </div>

              <div className="bg-white/10 backdrop-blur-lg border border-white/20 rounded-2xl p-6">
                <h3 className="text-xl font-bold text-white mb-4">
                  Average Volume per Market
                </h3>
                <div className="flex items-center justify-center py-8">
                  <div className="text-center">
                    <div className="text-5xl font-bold text-white mb-2">
                      {formatCurrency(
                        metrics.marketsCreated > 0
                          ? metrics.totalVolumeGenerated /
                              metrics.marketsCreated
                          : 0
                      )}
                    </div>
                    <p className="text-gray-400">SUI per market</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Oracle Tab */}
        {selectedTab === "oracle" && (
          <div className="space-y-6">
            {metrics.oracleStats ? (
              <>
                {/* Oracle Stats */}
                <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                  <StatCard
                    title="Total Resolutions"
                    value={metrics.oracleStats.totalResolutions}
                    subtitle="Markets resolved"
                    icon={Activity}
                    color="blue"
                  />
                  <StatCard
                    title="Accuracy Rate"
                    value={formatPercentage(metrics.oracleStats.accuracyRate)}
                    subtitle={`${metrics.oracleStats.correctResolutions} correct`}
                    icon={Award}
                    color="green"
                  />
                  <StatCard
                    title="Avg Response Time"
                    value={`${Math.floor(
                      metrics.oracleStats.averageResponseTime / 60
                    )}m`}
                    subtitle="Average time to resolve"
                    icon={Clock}
                    color="purple"
                  />
                  <StatCard
                    title="Fees Earned"
                    value={`${formatCurrency(
                      metrics.oracleStats.totalFeesEarned
                    )} SUI`}
                    subtitle="Oracle fees"
                    icon={DollarSign}
                    color="yellow"
                  />
                </div>

                {/* Oracle Performance */}
                <div className="bg-white/10 backdrop-blur-lg border border-white/20 rounded-2xl p-6">
                  <h3 className="text-xl font-bold text-white mb-4">
                    Oracle Performance
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div>
                      <h4 className="text-white font-semibold mb-3">
                        Resolution Accuracy
                      </h4>
                      <div className="space-y-2">
                        <div className="flex justify-between text-sm">
                          <span className="text-gray-300">Correct</span>
                          <span className="text-green-400">
                            {metrics.oracleStats.correctResolutions}
                          </span>
                        </div>
                        <div className="w-full bg-gray-700 rounded-full h-3">
                          <div
                            className="bg-green-500 h-3 rounded-full"
                            style={{
                              width: `${
                                (metrics.oracleStats.correctResolutions /
                                  metrics.oracleStats.totalResolutions) *
                                100
                              }%`,
                            }}
                          ></div>
                        </div>
                        <div className="flex justify-between text-sm mt-4">
                          <span className="text-gray-300">Incorrect</span>
                          <span className="text-red-400">
                            {metrics.oracleStats.totalResolutions -
                              metrics.oracleStats.correctResolutions}
                          </span>
                        </div>
                        <div className="w-full bg-gray-700 rounded-full h-3">
                          <div
                            className="bg-red-500 h-3 rounded-full"
                            style={{
                              width: `${
                                ((metrics.oracleStats.totalResolutions -
                                  metrics.oracleStats.correctResolutions) /
                                  metrics.oracleStats.totalResolutions) *
                                100
                              }%`,
                            }}
                          ></div>
                        </div>
                      </div>
                    </div>

                    <div>
                      <h4 className="text-white font-semibold mb-3">
                        Performance Metrics
                      </h4>
                      <div className="space-y-3">
                        <div className="flex justify-between items-center p-3 bg-white/5 rounded-lg">
                          <span className="text-gray-300">Success Rate</span>
                          <span className="text-white font-bold">
                            {formatPercentage(metrics.oracleStats.accuracyRate)}
                          </span>
                        </div>
                        <div className="flex justify-between items-center p-3 bg-white/5 rounded-lg">
                          <span className="text-gray-300">
                            Total Resolutions
                          </span>
                          <span className="text-white font-bold">
                            {metrics.oracleStats.totalResolutions}
                          </span>
                        </div>
                        <div className="flex justify-between items-center p-3 bg-white/5 rounded-lg">
                          <span className="text-gray-300">Avg Time</span>
                          <span className="text-white font-bold">
                            {Math.floor(
                              metrics.oracleStats.averageResponseTime / 60
                            )}
                            m {metrics.oracleStats.averageResponseTime % 60}s
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <div className="bg-white/10 backdrop-blur-lg border border-white/20 rounded-2xl p-12 text-center">
                <Award className="w-16 h-16 text-gray-400 mx-auto mb-4" />
                <h3 className="text-xl font-bold text-white mb-2">
                  No Oracle Activity
                </h3>
                <p className="text-gray-400">
                  You haven&apos;t performed any oracle resolutions yet.
                </p>
              </div>
            )}
          </div>
        )}

        {/* Risk Tab */}
        {selectedTab === "risk" && (
          <div className="space-y-6">
            {/* Risk Stats */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
              <StatCard
                title="Max Drawdown"
                value={formatPercentage(metrics.riskMetrics.maxDrawdown)}
                subtitle="Worst decline"
                icon={TrendingDown}
                color="red"
              />
              <StatCard
                title="Current Drawdown"
                value={formatPercentage(metrics.riskMetrics.currentDrawdown)}
                subtitle="From peak"
                icon={AlertTriangle}
                color="yellow"
              />
              <StatCard
                title="Sharpe Ratio"
                value={metrics.riskMetrics.sharpeRatio.toFixed(2)}
                subtitle="Risk-adjusted return"
                icon={BarChart3}
                color="blue"
              />
              <StatCard
                title="Win Rate"
                value={formatPercentage(metrics.riskMetrics.winRate)}
                subtitle="Profitable positions"
                icon={Award}
                color="green"
              />
            </div>

            {/* Risk Metrics Details */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="bg-white/10 backdrop-blur-lg border border-white/20 rounded-2xl p-6">
                <h3 className="text-xl font-bold text-white mb-4">
                  Risk Assessment
                </h3>
                <div className="space-y-4">
                  <div>
                    <div className="flex justify-between mb-2">
                      <span className="text-gray-300">Drawdown Risk</span>
                      <span
                        className={
                          metrics.riskMetrics.maxDrawdown < 10
                            ? "text-green-400"
                            : metrics.riskMetrics.maxDrawdown < 25
                            ? "text-yellow-400"
                            : "text-red-400"
                        }
                      >
                        {metrics.riskMetrics.maxDrawdown < 10
                          ? "Low"
                          : metrics.riskMetrics.maxDrawdown < 25
                          ? "Medium"
                          : "High"}
                      </span>
                    </div>
                    <div className="w-full bg-gray-700 rounded-full h-2">
                      <div
                        className={`h-2 rounded-full ${
                          metrics.riskMetrics.maxDrawdown < 10
                            ? "bg-green-500"
                            : metrics.riskMetrics.maxDrawdown < 25
                            ? "bg-yellow-500"
                            : "bg-red-500"
                        }`}
                        style={{
                          width: `${Math.min(
                            100,
                            metrics.riskMetrics.maxDrawdown
                          )}%`,
                        }}
                      ></div>
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between mb-2">
                      <span className="text-gray-300">Sharpe Ratio</span>
                      <span
                        className={
                          metrics.riskMetrics.sharpeRatio > 2
                            ? "text-green-400"
                            : metrics.riskMetrics.sharpeRatio > 1
                            ? "text-yellow-400"
                            : "text-red-400"
                        }
                      >
                        {metrics.riskMetrics.sharpeRatio > 2
                          ? "Excellent"
                          : metrics.riskMetrics.sharpeRatio > 1
                          ? "Good"
                          : "Poor"}
                      </span>
                    </div>
                    <p className="text-sm text-gray-400">
                      {metrics.riskMetrics.sharpeRatio > 2
                        ? "Exceptional risk-adjusted returns"
                        : metrics.riskMetrics.sharpeRatio > 1
                        ? "Solid risk-adjusted returns"
                        : "Consider improving risk management"}
                    </p>
                  </div>
                </div>
              </div>

              <div className="bg-white/10 backdrop-blur-lg border border-white/20 rounded-2xl p-6">
                <h3 className="text-xl font-bold text-white mb-4">
                  Performance Streaks
                </h3>
                <div className="space-y-4">
                  <div className="flex items-center justify-between p-4 bg-green-500/10 border border-green-500/30 rounded-lg">
                    <div>
                      <p className="text-gray-300 text-sm">Consecutive Wins</p>
                      <p className="text-white text-2xl font-bold">
                        {metrics.riskMetrics.consecutiveWins}
                      </p>
                    </div>
                    <TrendingUp className="w-8 h-8 text-green-400" />
                  </div>

                  <div className="flex items-center justify-between p-4 bg-red-500/10 border border-red-500/30 rounded-lg">
                    <div>
                      <p className="text-gray-300 text-sm">
                        Consecutive Losses
                      </p>
                      <p className="text-white text-2xl font-bold">
                        {metrics.riskMetrics.consecutiveLosses}
                      </p>
                    </div>
                    <TrendingDown className="w-8 h-8 text-red-400" />
                  </div>

                  <div className="flex items-center justify-between p-4 bg-blue-500/10 border border-blue-500/30 rounded-lg">
                    <div>
                      <p className="text-gray-300 text-sm">Win Rate</p>
                      <p className="text-white text-2xl font-bold">
                        {formatPercentage(metrics.riskMetrics.winRate)}
                      </p>
                    </div>
                    <Award className="w-8 h-8 text-blue-400" />
                  </div>
                </div>
              </div>
            </div>

            {/* Risk Recommendations */}
            <div className="bg-gradient-to-br from-yellow-500/20 to-orange-500/20 backdrop-blur-lg border border-yellow-500/30 rounded-2xl p-6">
              <div className="flex items-start gap-4">
                <AlertTriangle className="w-6 h-6 text-yellow-400 flex-shrink-0 mt-1" />
                <div>
                  <h3 className="text-xl font-bold text-white mb-2">
                    Risk Management Recommendations
                  </h3>
                  <ul className="space-y-2 text-gray-300">
                    {metrics.riskMetrics.maxDrawdown > 25 && (
                      <li>
                        ⚠️ High drawdown detected. Consider diversifying
                        liquidity across more markets.
                      </li>
                    )}
                    {metrics.riskMetrics.sharpeRatio < 1 && (
                      <li>
                        📉 Low risk-adjusted returns. Review market selection
                        strategy.
                      </li>
                    )}
                    {metrics.riskMetrics.winRate < 50 && (
                      <li>
                        🎯 Win rate below 50%. Focus on market analysis and
                        timing.
                      </li>
                    )}
                    {metrics.riskMetrics.consecutiveLosses >= 3 && (
                      <li>
                        🛑 Recent losing streak. Consider reducing position
                        sizes.
                      </li>
                    )}
                    {metrics.riskMetrics.maxDrawdown < 10 &&
                      metrics.riskMetrics.sharpeRatio > 2 &&
                      metrics.riskMetrics.winRate > 60 && (
                        <li>
                          ✅ Excellent risk management! Maintain current
                          strategy.
                        </li>
                      )}
                  </ul>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
