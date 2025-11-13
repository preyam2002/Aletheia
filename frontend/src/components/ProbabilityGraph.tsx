'use client';

import { useProbabilityHistory } from '@/hooks/useProbabilityHistory';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Spinner } from '@/components/ui/spinner';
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

  return (
    <Card className="glassmorphic">
      <CardHeader>
        <CardTitle>Probability History</CardTitle>
      </CardHeader>
      <CardContent>
        <ResponsiveContainer width="100%" height={300}>
          <LineChart data={chartData}>
            <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
            <XAxis
              dataKey="time"
              stroke="#9ca3af"
              style={{ fontSize: '12px' }}
            />
            <YAxis
              domain={[0, 100]}
              stroke="#9ca3af"
              style={{ fontSize: '12px' }}
              tickFormatter={(value) => `${value}%`}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: '#1f2937',
                border: '1px solid #374151',
                borderRadius: '8px',
              }}
              labelStyle={{ color: '#f9fafb' }}
              formatter={(value: number) => [`${value.toFixed(1)}%`, '']}
            />
            <Legend />
            <Line
              type="monotone"
              dataKey="yes"
              stroke="#10b981"
              strokeWidth={2}
              name="YES Probability"
              dot={false}
            />
            <Line
              type="monotone"
              dataKey="no"
              stroke="#ef4444"
              strokeWidth={2}
              name="NO Probability"
              dot={false}
            />
          </LineChart>
        </ResponsiveContainer>
        <div className="mt-4 text-xs text-muted-foreground text-center">
          {data.length} data points • Updates every 10 seconds
        </div>
      </CardContent>
    </Card>
  );
}
