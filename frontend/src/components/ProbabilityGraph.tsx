'use client';

import { useProbabilityHistory } from '@/hooks/useProbabilityHistory';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Spinner } from '@/components/ui/spinner';
import { Badge } from '@/components/ui/badge';
import { TrendingUp, TrendingDown, Activity } from 'lucide-react';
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
  ReferenceLine,
} from 'recharts';

interface ProbabilityGraphProps {
  marketId: string;
}

export function ProbabilityGraph({ marketId }: ProbabilityGraphProps) {
  const { data, loading, error } = useProbabilityHistory(marketId, 100);

  if (loading) {
    return (
      <Card className="glassmorphic">
        <CardContent className="flex items-center justify-center py-12">
          <Spinner size="lg" />
        </CardContent>
      </Card>
    );
  }

  if (error) {
    return (
      <Card className="border-destructive/50">
        <CardContent className="text-center py-8 text-destructive">
          <p>Failed to load probability history</p>
          <p className="text-sm mt-2">{error}</p>
        </CardContent>
      </Card>
    );
  }

  if (data.length === 0) {
    return (
      <Card className="glassmorphic">
        <CardContent className="text-center py-8 text-muted-foreground">
          No trading history yet. Be the first to trade!
        </CardContent>
      </Card>
    );
  }

  // Transform data for the chart
  const chartData = data.map((snapshot) => ({
    time: new Date(snapshot.timestamp).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    }),
    timestamp: snapshot.timestamp,
    yes: snapshot.probabilityYes / 100, // Convert basis points to percentage
    no: (10000 - snapshot.probabilityYes) / 100,
  }));

  // Calculate change
  const firstYes = chartData[0]?.yes || 0;
  const lastYes = chartData[chartData.length - 1]?.yes || 0;
  const change = lastYes - firstYes;
  const changePercent = firstYes > 0 ? ((change / firstYes) * 100) : 0;

  // Get volatility indicator
  const getVolatility = () => {
    if (data.length < 10) return { level: 'Low', color: 'text-green-500' };

    let totalChange = 0;
    for (let i = 1; i < data.length; i++) {
      const change = Math.abs(data[i].probabilityYes - data[i-1].probabilityYes);
      totalChange += change;
    }
    const avgChange = totalChange / (data.length - 1);

    if (avgChange > 500) return { level: 'High', color: 'text-red-500' };
    if (avgChange > 200) return { level: 'Medium', color: 'text-yellow-500' };
    return { level: 'Low', color: 'text-green-500' };
  };

  const volatility = getVolatility();

  // Custom tooltip
  const CustomTooltip = ({ active, payload }: any) => {
    if (active && payload && payload.length) {
      return (
        <div className="glassmorphic p-4 border border-border/50 shadow-2xl rounded-lg backdrop-blur-md">
          <p className="text-sm font-semibold mb-3 text-primary">{payload[0].payload.time}</p>
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-6">
              <div className="flex items-center gap-2">
                <div className="w-3 h-3 rounded-full bg-green-500 animate-pulse" />
                <span className="text-xs text-muted-foreground">YES</span>
              </div>
              <span className="text-base font-bold text-green-500 font-data">
                {payload[0].value.toFixed(2)}%
              </span>
            </div>
            <div className="flex items-center justify-between gap-6">
              <div className="flex items-center gap-2">
                <div className="w-3 h-3 rounded-full bg-red-500 animate-pulse" />
                <span className="text-xs text-muted-foreground">NO</span>
              </div>
              <span className="text-base font-bold text-red-500 font-data">
                {payload[1].value.toFixed(2)}%
              </span>
            </div>
          </div>
        </div>
      );
    }
    return null;
  };

  return (
    <Card className="glassmorphic border-primary/20 shadow-lg">
      <CardHeader>
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div className="flex items-center gap-2">
            <Activity className="h-5 w-5 text-primary" />
            <CardTitle className="text-lg md:text-xl">Probability History</CardTitle>
          </div>
          <div className="flex items-center gap-3 flex-wrap">
            {change !== 0 && (
              <Badge variant={change > 0 ? "default" : "destructive"} className="gap-1.5 px-3 py-1">
                {change > 0 ? (
                  <TrendingUp className="h-3.5 w-3.5" />
                ) : (
                  <TrendingDown className="h-3.5 w-3.5" />
                )}
                <span className="font-data">
                  {change > 0 ? '+' : ''}{changePercent.toFixed(2)}%
                </span>
              </Badge>
            )}
            <Badge variant="outline" className={`gap-1.5 ${volatility.color}`}>
              <Activity className="h-3 w-3" />
              {volatility.level} Volatility
            </Badge>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <ResponsiveContainer width="100%" height={350}>
          <AreaChart data={chartData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="colorYes" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#10b981" stopOpacity={0.3}/>
                <stop offset="95%" stopColor="#10b981" stopOpacity={0}/>
              </linearGradient>
              <linearGradient id="colorNo" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#ef4444" stopOpacity={0.3}/>
                <stop offset="95%" stopColor="#ef4444" stopOpacity={0}/>
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.2} />
            <XAxis
              dataKey="time"
              stroke="hsl(var(--muted-foreground))"
              style={{ fontSize: '11px' }}
              tickLine={false}
              axisLine={{ strokeWidth: 1.5 }}
            />
            <YAxis
              domain={[0, 100]}
              stroke="hsl(var(--muted-foreground))"
              style={{ fontSize: '11px' }}
              tickFormatter={(value) => `${value}%`}
              tickLine={false}
              axisLine={{ strokeWidth: 1.5 }}
            />
            <ReferenceLine
              y={50}
              stroke="hsl(var(--muted-foreground))"
              strokeDasharray="5 5"
              strokeWidth={1.5}
              label={{ value: '50%', position: 'right', fill: 'hsl(var(--muted-foreground))' }}
            />
            <Tooltip
              content={<CustomTooltip />}
              cursor={{
                stroke: 'hsl(var(--primary))',
                strokeWidth: 2,
                strokeDasharray: '5 5'
              }}
            />
            <Legend
              wrapperStyle={{ paddingTop: '20px' }}
              iconType="circle"
              formatter={(value) => <span className="font-medium">{value}</span>}
            />
            <Area
              type="monotone"
              dataKey="yes"
              stroke="#10b981"
              strokeWidth={2.5}
              fill="url(#colorYes)"
              name="YES Probability"
              animationDuration={1200}
              animationEasing="ease-in-out"
            />
            <Area
              type="monotone"
              dataKey="no"
              stroke="#ef4444"
              strokeWidth={2.5}
              fill="url(#colorNo)"
              name="NO Probability"
              animationDuration={1200}
              animationEasing="ease-in-out"
            />
          </AreaChart>
        </ResponsiveContainer>
        <div className="mt-4 flex items-center justify-between text-xs text-muted-foreground">
          <span>{data.length} data points</span>
          <span>Updates every 10 seconds</span>
        </div>
      </CardContent>
    </Card>
  );
}
