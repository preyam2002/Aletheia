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
        borderColor: 'rgb(16, 185, 129)',
        backgroundColor: (context: any) => {
          const ctx = context.chart.ctx;
          const gradient = ctx.createLinearGradient(0, 0, 0, 300);
          gradient.addColorStop(0, 'rgba(16, 185, 129, 0.4)');
          gradient.addColorStop(1, 'rgba(16, 185, 129, 0.0)');
          return gradient;
        },
        fill: true,
        tension: 0.4,
        pointRadius: 0,
        pointHoverRadius: 8,
        pointHoverBackgroundColor: 'rgb(16, 185, 129)',
        pointHoverBorderColor: 'white',
        pointHoverBorderWidth: 2,
        borderWidth: 3,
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
    animation: {
      duration: 1000,
      easing: 'easeInOutQuart' as const,
    },
    plugins: {
      legend: {
        display: false,
      },
      tooltip: {
        enabled: true,
        backgroundColor: 'rgba(0, 0, 0, 0.9)',
        padding: 16,
        titleColor: 'rgb(16, 185, 129)',
        titleFont: {
          size: 14,
          weight: 'bold' as const,
        },
        bodyColor: 'rgb(229, 231, 235)',
        bodyFont: {
          size: 13,
        },
        borderColor: 'rgb(16, 185, 129)',
        borderWidth: 2,
        displayColors: true,
        boxWidth: 8,
        boxHeight: 8,
        usePointStyle: true,
        callbacks: {
          label: function(context: any) {
            return `YES: ${context.parsed.y.toFixed(2)}%`;
          },
          afterLabel: function(context: any) {
            const noProb = 100 - context.parsed.y;
            return `NO: ${noProb.toFixed(2)}%`;
          },
        },
      },
    },
    scales: {
      x: {
        display: true,
        grid: {
          display: true,
          color: 'rgba(255, 255, 255, 0.05)',
          drawBorder: false,
        },
        ticks: {
          color: 'rgba(255, 255, 255, 0.6)',
          maxRotation: 0,
          autoSkip: true,
          maxTicksLimit: 8,
          font: {
            size: 11,
          },
        },
      },
      y: {
        display: true,
        min: 0,
        max: 100,
        grid: {
          color: 'rgba(255, 255, 255, 0.05)',
          drawBorder: false,
        },
        ticks: {
          color: 'rgba(255, 255, 255, 0.6)',
          callback: function(value: any) {
            return value + '%';
          },
          font: {
            size: 11,
          },
        },
      },
    },
  };

  return (
    <Card className="glassmorphic">
      <CardHeader>
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <CardTitle className="flex items-center gap-2 mb-2 text-lg md:text-xl">
              <Calendar className="h-4 w-4 md:h-5 md:w-5 text-primary" />
              Price History
            </CardTitle>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xl md:text-2xl font-bold font-data">
                {(currentProbability / 100).toFixed(2)}%
              </span>
              {change.value !== 0 && (
                <Badge variant={change.value > 0 ? 'default' : 'destructive'} className="gap-1 text-xs">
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
          <div className="flex gap-1 md:gap-2 w-full md:w-auto overflow-x-auto pb-2 md:pb-0">
            {(['1d', '7d', '30d', '90d', 'all'] as const).map((r) => (
              <Button
                key={r}
                size="sm"
                variant={range === r ? 'default' : 'outline'}
                onClick={() => setRange(r)}
                className="min-w-[45px] md:min-w-[50px] text-xs md:text-sm flex-shrink-0"
              >
                {r === 'all' ? 'All' : r.toUpperCase()}
              </Button>
            ))}
          </div>
        </div>
      </CardHeader>
      <CardContent className="p-2 md:p-6">
        {loading ? (
          <div className="h-[250px] md:h-[300px] flex items-center justify-center">
            <div className="text-muted-foreground text-sm md:text-base">Loading chart data...</div>
          </div>
        ) : priceData.length === 0 ? (
          <div className="h-[250px] md:h-[300px] flex items-center justify-center">
            <div className="text-center">
              <Calendar className="h-10 w-10 md:h-12 md:w-12 text-muted-foreground mx-auto mb-4" />
              <p className="text-muted-foreground text-sm md:text-base">No historical data available yet</p>
            </div>
          </div>
        ) : (
          <div className="h-[250px] md:h-[300px]">
            <Line data={chartData} options={chartOptions} />
          </div>
        )}
      </CardContent>
    </Card>
  );
}
