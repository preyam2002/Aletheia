'use client';

import { useEffect, useRef, useState } from 'react';
import { useProbabilityHistory, ProbabilitySnapshot } from '@/hooks/useProbabilityHistory';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Spinner } from '@/components/ui/spinner';
import { Badge } from '@/components/ui/badge';
import { TrendingUp, TrendingDown, Activity } from 'lucide-react';
import { createChart, ColorType, IChartApi, ISeriesApi, Time, AreaSeries } from 'lightweight-charts';

interface ProbabilityGraphProps {
  marketId: string;
  data?: ProbabilitySnapshot[];
  loading?: boolean;
  error?: string | null;
}

export function ProbabilityGraph({ marketId, data: externalData, loading: externalLoading, error: externalError }: ProbabilityGraphProps) {
  const { data: internalData, loading: internalLoading, error: internalError } = useProbabilityHistory(marketId, 100);

  const data = externalData || internalData;
  const loading = externalLoading !== undefined ? externalLoading : internalLoading;
  const error = externalError !== undefined ? externalError : internalError;
  const chartContainerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const yesSeriesRef = useRef<ISeriesApi<"Area"> | null>(null);
  const noSeriesRef = useRef<ISeriesApi<"Area"> | null>(null);

  // Calculate change and volatility (kept from original)
  const firstYes = data.length > 0 ? data[0].probabilityYes / 100 : 0;
  const lastYes = data.length > 0 ? data[data.length - 1].probabilityYes / 100 : 0;
  const change = lastYes - firstYes;
  const changePercent = firstYes > 0 ? ((change / firstYes) * 100) : 0;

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

  const [tooltip, setTooltip] = useState<{
    visible: boolean;
    x: number;
    y: number;
    yesValue: number;
    noValue: number;
    time: string;
  } | null>(null);

  // ... (existing code)

  useEffect(() => {
    if (!chartContainerRef.current) return;

    // Initialize chart
    const chart = createChart(chartContainerRef.current, {
      layout: {
        background: { type: ColorType.Solid, color: 'transparent' },
        textColor: '#9ca3af', // text-muted-foreground
      },
      grid: {
        vertLines: { color: 'rgba(255, 255, 255, 0.1)' },
        horzLines: { color: 'rgba(255, 255, 255, 0.1)' },
      },
      width: chartContainerRef.current.clientWidth,
      height: 350,
      timeScale: {
        timeVisible: true,
        secondsVisible: false,
        borderColor: 'rgba(255, 255, 255, 0.1)',
      },
      rightPriceScale: {
        borderColor: 'rgba(255, 255, 255, 0.1)',
        scaleMargins: {
          top: 0.1,
          bottom: 0.1,
        },
      },
      crosshair: {
        vertLine: {
          width: 1,
          color: 'rgba(255, 255, 255, 0.4)',
          style: 0,
        },
        horzLine: {
          visible: false,
          labelVisible: false,
        },
      },
    });

    chartRef.current = chart;

    // Add YES series
    const yesSeries = chart.addSeries(AreaSeries, {
      lineColor: '#10b981',
      topColor: 'rgba(16, 185, 129, 0.4)',
      bottomColor: 'rgba(16, 185, 129, 0.0)',
      lineWidth: 2,
      priceFormat: {
        type: 'price',
        precision: 2,
        minMove: 0.01,
      },
    }) as ISeriesApi<"Area">;
    yesSeriesRef.current = yesSeries;

    // Add NO series
    const noSeries = chart.addSeries(AreaSeries, {
      lineColor: '#ef4444',
      topColor: 'rgba(239, 68, 68, 0.4)',
      bottomColor: 'rgba(239, 68, 68, 0.0)',
      lineWidth: 2,
      priceFormat: {
        type: 'price',
        precision: 2,
        minMove: 0.01,
      },
    }) as ISeriesApi<"Area">;
    noSeriesRef.current = noSeries;

    // Subscribe to crosshair move
    chart.subscribeCrosshairMove((param) => {
      if (
        param.point === undefined ||
        !param.time ||
        param.point.x < 0 ||
        param.point.x > chartContainerRef.current!.clientWidth ||
        param.point.y < 0 ||
        param.point.y > chartContainerRef.current!.clientHeight
      ) {
        setTooltip(null);
      } else {
        const yesData = param.seriesData.get(yesSeries);
        const noData = param.seriesData.get(noSeries);
        
        const yesValue = yesData && 'value' in yesData ? (yesData.value as number) : 0;
        const noValue = noData && 'value' in noData ? (noData.value as number) : 0;

        const date = new Date((param.time as number) * 1000);
        const timeStr = date.toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        });

        // Calculate tooltip position
        // Ensure tooltip doesn't go off screen
        const tooltipWidth = 200; // Approximate width
        const tooltipHeight = 120; // Approximate height
        
        let x = param.point.x as any;
        let y = param.point.y as any;

        if (x + tooltipWidth > chartContainerRef.current!.clientWidth) {
            x = x - tooltipWidth - 20;
        } else {
            x = x + 20;
        }

        if (y + tooltipHeight > chartContainerRef.current!.clientHeight) {
            y = y - tooltipHeight - 20;
        } else {
            y = y + 20;
        }
        
        // Keep y within bounds
        y = Math.max(0, Math.min(y, chartContainerRef.current!.clientHeight - tooltipHeight));


        setTooltip({
          visible: true,
          x,
          y,
          yesValue,
          noValue,
          time: timeStr,
        });
      }
    });

    // Handle resize
    const handleResize = () => {
      if (chartContainerRef.current) {
        chart.applyOptions({ width: chartContainerRef.current.clientWidth });
      }
    };

    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      chart.remove();
    };
  }, []);

  // Update data
  useEffect(() => {
    if (!yesSeriesRef.current || !noSeriesRef.current || data.length === 0) return;

    // Sort data by timestamp ascending
    const sortedData = [...data].sort((a, b) => a.timestamp - b.timestamp);

    const yesData = sortedData.map(d => ({
      time: Math.floor(d.timestamp / 1000) as Time, // Convert ms to seconds (integer)
      value: d.probabilityYes / 100,
    }));

    const noData = sortedData.map(d => ({
      time: Math.floor(d.timestamp / 1000) as Time,
      value: (10000 - d.probabilityYes) / 100,
    }));

    // Deduplicate by time
    const uniqueYesData = yesData.filter((v, i, a) => i === 0 || v.time !== a[i - 1].time);
    const uniqueNoData = noData.filter((v, i, a) => i === 0 || v.time !== a[i - 1].time);

    yesSeriesRef.current.setData(uniqueYesData);
    noSeriesRef.current.setData(uniqueNoData);
    
    if (chartRef.current) {
        chartRef.current.timeScale().fitContent();
    }

  }, [data]);

  if (loading && data.length === 0) {
    return (
      <Card className="glassmorphic">
        <CardContent className="flex items-center justify-center py-12">
          <Spinner size="lg" />
        </CardContent>
      </Card>
    );
  }

  if (error && data.length === 0) {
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
        <div className="relative">
            <div ref={chartContainerRef} className="w-full h-[350px]" />
            {tooltip && tooltip.visible && (
                <div
                    className="absolute z-10 glassmorphic p-3 border border-border/50 shadow-2xl rounded-lg backdrop-blur-md pointer-events-none"
                    style={{
                        left: tooltip.x,
                        top: tooltip.y,
                        minWidth: '180px',
                    }}
                >
                    <p className="text-sm font-semibold mb-2 text-primary">{tooltip.time}</p>
                    <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-4">
                            <div className="flex items-center gap-2">
                                <div className="w-2 h-2 rounded-full bg-green-500" />
                                <span className="text-xs text-muted-foreground">YES</span>
                            </div>
                            <span className="text-sm font-bold text-green-500 font-data">
                                {tooltip.yesValue.toFixed(2)}%
                            </span>
                        </div>
                        <div className="flex items-center justify-between gap-4">
                            <div className="flex items-center gap-2">
                                <div className="w-2 h-2 rounded-full bg-red-500" />
                                <span className="text-xs text-muted-foreground">NO</span>
                            </div>
                            <span className="text-sm font-bold text-red-500 font-data">
                                {tooltip.noValue.toFixed(2)}%
                            </span>
                        </div>
                    </div>
                </div>
            )}
        </div>
        <div className="mt-4 flex items-center justify-between text-xs text-muted-foreground">
          <span>{data.length} data points</span>
          <span>Updates every 10 seconds</span>
        </div>
      </CardContent>
    </Card>
  );
}
