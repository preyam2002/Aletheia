'use client';

import { useProbabilityHistory } from '@/hooks/useProbabilityHistory';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Spinner } from '@/components/ui/spinner';
import { TrendingUp, TrendingDown } from 'lucide-react';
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
      <Card className="glassmorphic border-destructive/50">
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

  // Custom tooltip
  const CustomTooltip = ({ active, payload }: any) => {
    if (active && payload && payload.length) {
      return (
        <div className="glassmorphic p-3 border border-border/50 shadow-xl">
          <p className="text-sm font-semibold mb-2">{payload[0].payload.time}</p>
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full bg-green-500" />
              <span className="text-xs text-muted-foreground">YES:</span>
              <span className="text-sm font-bold text-green-500">
                {payload[0].value.toFixed(2)}%
              </span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full bg-red-500" />
              <span className="text-xs text-muted-foreground">NO:</span>
              <span className="text-sm font-bold text-red-500">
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
    <Card className="glassmorphic">
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle>Probability History</CardTitle>
          <div className="flex items-center gap-2">
            {change !== 0 && (
              <div className={`flex items-center gap-1 text-sm font-semibold ${
                change > 0 ? 'text-green-500' : 'text-red-500'
              }`}>
                {change > 0 ? (
                  <TrendingUp className="h-4 w-4" />
                ) : (
                  <TrendingDown className="h-4 w-4" />
                )}
                {change > 0 ? '+' : ''}{changePercent.toFixed(2)}%
              </div>
            )}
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
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.3} />
            <XAxis
              dataKey="time"
              stroke="hsl(var(--muted-foreground))"
              style={{ fontSize: '12px' }}
              tickLine={false}
            />
            <YAxis
              domain={[0, 100]}
              stroke="hsl(var(--muted-foreground))"
              style={{ fontSize: '12px' }}
              tickFormatter={(value) => `${value}%`}
              tickLine={false}
            />
            <Tooltip content={<CustomTooltip />} cursor={{ stroke: 'hsl(var(--primary))', strokeWidth: 1 }} />
            <Legend
              wrapperStyle={{ paddingTop: '20px' }}
              iconType="circle"
            />
            <Area
              type="monotone"
              dataKey="yes"
              stroke="#10b981"
              strokeWidth={3}
              fill="url(#colorYes)"
              name="YES Probability"
              animationDuration={1000}
            />
            <Area
              type="monotone"
              dataKey="no"
              stroke="#ef4444"
              strokeWidth={3}
              fill="url(#colorNo)"
              name="NO Probability"
              animationDuration={1000}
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
