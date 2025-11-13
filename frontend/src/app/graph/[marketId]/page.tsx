"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  Area,
  AreaChart,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ArrowLeft, MessageSquare, TrendingUp, BarChart3 } from "lucide-react";
import { useProbabilityHistory } from "@/hooks/useProbabilityHistory";
import { CommentSection } from "@/components/CommentSection";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4001";

interface Market {
  id: string;
  marketId: string;
  statement: string;
  creator: string;
  createdAt: number;
  probabilityYes: number;
  qYes: number;
  qNo: number;
  closeTime: number;
  resolveTime: number;
}

export default function GraphPage() {
  const params = useParams();
  const router = useRouter();
  const marketId = params.marketId as string;
  const [market, setMarket] = useState<Market | null>(null);
  const [loading, setLoading] = useState(true);
  const [chartType, setChartType] = useState<"line" | "area">("area");
  const { data, loading: historyLoading } = useProbabilityHistory(
    marketId,
    500
  );

  useEffect(() => {
    const fetchMarket = async () => {
      try {
        const response = await fetch(`${API_URL}/api/markets/${marketId}`);
        if (!response.ok) throw new Error("Failed to fetch market");
        const data = await response.json();
        setMarket(data);
      } catch (error) {
        console.error("Error fetching market:", error);
      } finally {
        setLoading(false);
      }
    };

    if (marketId) {
      fetchMarket();
    }
  }, [marketId]);

  const chartData = data.map((snapshot) => ({
    time: new Date(snapshot.timestamp).toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }),
    timestamp: snapshot.timestamp,
    yes: snapshot.probabilityYes / 100,
    no: (10000 - snapshot.probabilityYes) / 100,
  }));

  const currentYes =
    chartData.length > 0 ? chartData[chartData.length - 1].yes : 50;
  const currentNo =
    chartData.length > 0 ? chartData[chartData.length - 1].no : 50;
  const change24h = chartData.length > 1 ? currentYes - chartData[0].yes : 0;

  if (loading || !market) {
    return (
      <div className="min-h-screen bg-black flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-gray-600"></div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-black text-white">
      {/* Header */}
      <div className="border-b border-gray-800 bg-black/80 backdrop-blur-xl sticky top-0 z-50">
        <div className="container mx-auto px-4 py-4">
          <div className="flex items-center gap-4">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => router.back()}
              className="hover:bg-gray-900"
            >
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back
            </Button>
            <div className="flex-1">
              <h1 className="text-xl font-bold text-gray-200">
                Market Analysis
              </h1>
            </div>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-4 py-8 max-w-7xl">
        {/* Market Info Card */}
        <Card className="bg-gray-900/50 border-gray-800 backdrop-blur-xl mb-6 shadow-2xl">
          <CardHeader>
            <CardTitle className="text-2xl font-bold text-gray-200">
              {market.statement}
            </CardTitle>
            <div className="text-sm text-gray-400 mt-2">
              Created by {market.creator?.slice(0, 6)}...
              {market.creator?.slice(-4)} •{" "}
              {new Date(market.createdAt).toLocaleDateString()}{" "}
              {new Date(market.createdAt).toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
              })}
            </div>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-gray-800/50 border border-gray-700/50 rounded-lg p-4">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm text-gray-400">YES Probability</span>
                  <TrendingUp className="w-4 h-4 text-gray-400" />
                </div>
                <div className="text-3xl font-bold text-gray-300">
                  {currentYes.toFixed(1)}%
                </div>
                {change24h !== 0 && (
                  <div
                    className={`text-sm mt-1 ${
                      change24h > 0 ? "text-gray-300" : "text-gray-500"
                    }`}
                  >
                    {change24h > 0 ? "+" : ""}
                    {change24h.toFixed(1)}% change
                  </div>
                )}
              </div>

              <div className="bg-gray-800/50 border border-gray-700/50 rounded-lg p-4">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm text-gray-400">NO Probability</span>
                  <TrendingUp className="w-4 h-4 text-gray-400 rotate-180" />
                </div>
                <div className="text-3xl font-bold text-gray-300">
                  {currentNo.toFixed(1)}%
                </div>
              </div>

              <div className="bg-gray-800/50 border border-gray-700/50 rounded-lg p-4">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm text-gray-400">Data Points</span>
                  <BarChart3 className="w-4 h-4 text-gray-400" />
                </div>
                <div className="text-3xl font-bold text-gray-300">
                  {chartData.length}
                </div>
                <div className="text-sm text-gray-400 mt-1">
                  Updates every 10s
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Chart Controls */}
        <div className="flex gap-2 mb-4">
          <Button
            variant={chartType === "area" ? "default" : "outline"}
            size="sm"
            onClick={() => setChartType("area")}
            className={
              chartType === "area" ? "bg-gray-700 hover:bg-gray-600" : ""
            }
          >
            Area Chart
          </Button>
          <Button
            variant={chartType === "line" ? "default" : "outline"}
            size="sm"
            onClick={() => setChartType("line")}
            className={
              chartType === "line" ? "bg-gray-700 hover:bg-gray-600" : ""
            }
          >
            Line Chart
          </Button>
        </div>

        {/* Chart Card */}
        <Card className="bg-gray-900/50 border-gray-800 backdrop-blur-xl mb-6 shadow-2xl">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-gray-400" />
              Probability History
            </CardTitle>
          </CardHeader>
          <CardContent>
            {historyLoading ? (
              <div className="h-[500px] flex items-center justify-center">
                <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-gray-600"></div>
              </div>
            ) : chartData.length === 0 ? (
              <div className="h-[500px] flex items-center justify-center text-gray-400">
                No historical data available yet
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={500}>
                {chartType === "area" ? (
                  <AreaChart data={chartData}>
                    <defs>
                      <linearGradient id="colorYes" x1="0" y1="0" x2="0" y2="1">
                        <stop
                          offset="5%"
                          stopColor="#9ca3af"
                          stopOpacity={0.8}
                        />
                        <stop
                          offset="95%"
                          stopColor="#9ca3af"
                          stopOpacity={0.1}
                        />
                      </linearGradient>
                      <linearGradient id="colorNo" x1="0" y1="0" x2="0" y2="1">
                        <stop
                          offset="5%"
                          stopColor="#6b7280"
                          stopOpacity={0.8}
                        />
                        <stop
                          offset="95%"
                          stopColor="#6b7280"
                          stopOpacity={0.1}
                        />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                    <XAxis
                      dataKey="time"
                      stroke="#9ca3af"
                      style={{ fontSize: "12px" }}
                    />
                    <YAxis
                      domain={[0, 100]}
                      stroke="#9ca3af"
                      style={{ fontSize: "12px" }}
                      tickFormatter={(value) => `${value}%`}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#111827",
                        border: "1px solid #374151",
                        borderRadius: "8px",
                      }}
                      labelStyle={{ color: "#f3f4f6" }}
                      formatter={(value: number) => [
                        `${value.toFixed(2)}%`,
                        "",
                      ]}
                    />
                    <Legend />
                    <Area
                      type="monotone"
                      dataKey="yes"
                      stroke="#9ca3af"
                      fillOpacity={1}
                      fill="url(#colorYes)"
                      strokeWidth={2}
                      name="YES Probability"
                    />
                    <Area
                      type="monotone"
                      dataKey="no"
                      stroke="#6b7280"
                      fillOpacity={1}
                      fill="url(#colorNo)"
                      strokeWidth={2}
                      name="NO Probability"
                    />
                  </AreaChart>
                ) : (
                  <LineChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                    <XAxis
                      dataKey="time"
                      stroke="#9ca3af"
                      style={{ fontSize: "12px" }}
                    />
                    <YAxis
                      domain={[0, 100]}
                      stroke="#9ca3af"
                      style={{ fontSize: "12px" }}
                      tickFormatter={(value) => `${value}%`}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#111827",
                        border: "1px solid #374151",
                        borderRadius: "8px",
                      }}
                      labelStyle={{ color: "#f3f4f6" }}
                      formatter={(value: number) => [
                        `${value.toFixed(2)}%`,
                        "",
                      ]}
                    />
                    <Legend />
                    <Line
                      type="monotone"
                      dataKey="yes"
                      stroke="#9ca3af"
                      strokeWidth={3}
                      name="YES Probability"
                      dot={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="no"
                      stroke="#6b7280"
                      strokeWidth={3}
                      name="NO Probability"
                      dot={false}
                    />
                  </LineChart>
                )}
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        {/* Comments Section */}
        <Card className="bg-gray-900/50 border-gray-800 backdrop-blur-xl shadow-2xl">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <MessageSquare className="w-5 h-5 text-gray-400" />
              Discussion
            </CardTitle>
          </CardHeader>
          <CardContent>
            <CommentSection marketId={marketId} />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
