"use client";

import { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Line } from 'react-chartjs-2';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler,
} from 'chart.js';
import { TrendingUp, TrendingDown, Calendar } from 'lucide-react';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler
);

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4001';

interface PriceDataPoint {
  timestamp: string;
  probabilityYes: number;
  probabilityNo: number;
  volume24h: number;
  trades24h: number;
}

interface MarketChartProps {
  marketId: string;
  currentProbability: number;
}

export function MarketChart({ marketId, currentProbability }: MarketChartProps) {
  const [priceData, setPriceData] = useState<PriceDataPoint[]>([]);
  const [range, setRange] = useState<'1d' | '7d' | '30d' | '90d' | 'all'>('7d');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadPriceHistory();
  }, [marketId, range]);

  const loadPriceHistory = async () => {
    try {
      setLoading(true);
      const res = await fetch(`${API_URL}/api/price-history/${marketId}?range=${range}`);

      if (res.ok) {
        const data = await res.json();
        setPriceData(data);
      }
    } catch (error) {
      console.error('Error loading price history:', error);
    } finally {
      setLoading(false);
    }
  };

  const formatDate = (timestamp: string) => {
    const date = new Date(timestamp);
    if (range === '1d') {
      return date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
    }
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };

  const calculateChange = () => {
    if (priceData.length < 2) return { value: 0, percentage: 0 };

    const first = priceData[0].probabilityYes / 100;
    const last = currentProbability / 100;
    const change = last - first;
    const percentage = (change / first) * 100;

    return { value: change, percentage };
  };

  const change = calculateChange();

  const chartData = {
    labels: priceData.map(d => formatDate(d.timestamp)),
    datasets: [
      {
        label: 'YES Probability',
        data: priceData.map(d => d.probabilityYes / 100),
        borderColor: 'rgb(99, 102, 241)',
        backgroundColor: 'rgba(99, 102, 241, 0.1)',
        fill: true,
        tension: 0.4,
        pointRadius: 0,
        pointHoverRadius: 6,
        borderWidth: 2,
      },
    ],
  };

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: {
      mode: 'index' as const,
      intersect: false,
    },
    plugins: {
      legend: {
        display: false,
      },
      tooltip: {
        backgroundColor: 'rgba(0, 0, 0, 0.8)',
        padding: 12,
        titleColor: 'rgb(255, 255, 255)',
        bodyColor: 'rgb(200, 200, 200)',
        borderColor: 'rgb(99, 102, 241)',
        borderWidth: 1,
        displayColors: false,
        callbacks: {
          label: function(context: any) {
            return `Probability: ${context.parsed.y.toFixed(2)}%`;
          },
        },
      },
    },
    scales: {
      x: {
        display: true,
        grid: {
          display: false,
          color: 'rgba(255, 255, 255, 0.05)',
        },
        ticks: {
          color: 'rgba(255, 255, 255, 0.5)',
          maxRotation: 0,
          autoSkip: true,
          maxTicksLimit: 8,
        },
      },
      y: {
        display: true,
        min: 0,
        max: 100,
        grid: {
          color: 'rgba(255, 255, 255, 0.05)',
        },
        ticks: {
          color: 'rgba(255, 255, 255, 0.5)',
          callback: function(value: any) {
            return value + '%';
          },
        },
      },
    },
  };

  return (
    <Card className="glassmorphic">
      <CardHeader>
        <div className="flex items-center justify-between flex-wrap gap-4">
          <div>
            <CardTitle className="flex items-center gap-2 mb-2">
              <Calendar className="h-5 w-5 text-primary" />
              Price History
            </CardTitle>
            <div className="flex items-center gap-2">
              <span className="text-2xl font-bold font-data">
                {(currentProbability / 100).toFixed(2)}%
              </span>
              {change.value !== 0 && (
                <Badge variant={change.value > 0 ? 'default' : 'destructive'} className="gap-1">
                  {change.value > 0 ? (
                    <TrendingUp className="h-3 w-3" />
                  ) : (
                    <TrendingDown className="h-3 w-3" />
                  )}
                  {change.value > 0 ? '+' : ''}{change.percentage.toFixed(2)}%
                </Badge>
              )}
            </div>
          </div>

          {/* Time Range Selector */}
          <div className="flex gap-2">
            {(['1d', '7d', '30d', '90d', 'all'] as const).map((r) => (
              <Button
                key={r}
                size="sm"
                variant={range === r ? 'default' : 'outline'}
                onClick={() => setRange(r)}
                className="min-w-[50px]"
              >
                {r === 'all' ? 'All' : r.toUpperCase()}
              </Button>
            ))}
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="h-[300px] flex items-center justify-center">
            <div className="text-muted-foreground">Loading chart data...</div>
          </div>
        ) : priceData.length === 0 ? (
          <div className="h-[300px] flex items-center justify-center">
            <div className="text-center">
              <Calendar className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
              <p className="text-muted-foreground">No historical data available yet</p>
            </div>
          </div>
        ) : (
          <div className="h-[300px]">
            <Line data={chartData} options={chartOptions} />
          </div>
        )}
      </CardContent>
    </Card>
  );
}
