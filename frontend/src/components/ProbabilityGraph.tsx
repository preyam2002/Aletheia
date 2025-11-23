"use client";

import { useEffect, useRef, useState } from "react";
import {
  useProbabilityHistory,
  ProbabilitySnapshot,
} from "@/hooks/useProbabilityHistory";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Spinner } from "@/components/ui/spinner";
import { Badge } from "@/components/ui/badge";
import { TrendingUp, TrendingDown, Activity } from "lucide-react";
import {
  createChart,
  ColorType,
  IChartApi,
  ISeriesApi,
  Time,
  AreaSeries,
} from "lightweight-charts";

interface ProbabilityGraphProps {
  marketId: string;
  data?: ProbabilitySnapshot[];
  loading?: boolean;
  error?: string | null;
  outcomes?: string[]; // For multi-outcome markets
  outcomeCount?: number; // For multi-outcome markets
}

export function ProbabilityGraph({
  marketId,
  data: externalData,
  loading: externalLoading,
  error: externalError,
  outcomes,
  outcomeCount,
}: ProbabilityGraphProps) {
  // Use external data from parent component (graph page).
  // Only fetch internally if no data is provided (standalone usage).
  const shouldUseFallback = !externalData && externalLoading === undefined;

  const {
    data: internalData,
    loading: internalLoading,
    error: internalError,
  } = useProbabilityHistory(marketId, 100);

  const data = externalData || internalData;
  const loading =
    externalLoading !== undefined ? externalLoading : (shouldUseFallback ? internalLoading : false);
  const error = externalError !== undefined ? externalError : (shouldUseFallback ? internalError : null);
  const chartContainerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const yesSeriesRef = useRef<ISeriesApi<"Area"> | null>(null);
  const noSeriesRef = useRef<ISeriesApi<"Area"> | null>(null);
  const outcomeSeriesRefs = useRef<Map<number, ISeriesApi<"Area">>>(new Map());
  const lastUpdateLengthRef = useRef<number>(0);

  // Detect if this is a multi-outcome market
  const isMultiOutcome = (outcomeCount && outcomeCount > 2) || 
    (data.length > 0 && data[0].outcomeProbabilities && data[0].outcomeProbabilities.length > 2);
  const numOutcomes = outcomeCount || (data.length > 0 && data[0].outcomeCount) || 
    (data.length > 0 && data[0].outcomeProbabilities?.length) || 2;

  // Calculate change and volatility
  let firstYes = 0;
  let lastYes = 0;
  let change = 0;
  let changePercent = 0;

  if (isMultiOutcome && data.length > 0) {
    // For multi-outcome, calculate average probability change
    const firstProbs = data[0].outcomeProbabilities || [];
    const lastProbs = data[data.length - 1].outcomeProbabilities || [];
    if (firstProbs.length > 0 && lastProbs.length > 0) {
      const firstAvg = firstProbs.reduce((a, b) => a + b, 0) / firstProbs.length;
      const lastAvg = lastProbs.reduce((a, b) => a + b, 0) / lastProbs.length;
      firstYes = firstAvg / 100;
      lastYes = lastAvg / 100;
      change = lastYes - firstYes;
      changePercent = firstYes > 0 ? ((change / firstYes) * 100) : 0;
    }
  } else {
    // Binary market
    firstYes = data.length > 0 && data[0].probabilityYes !== undefined ? data[0].probabilityYes / 100 : 0;
    const lastItem = data.length > 0 ? data[data.length - 1] : undefined;
    lastYes = lastItem?.probabilityYes !== undefined ? lastItem.probabilityYes / 100 : 0;
    change = lastYes - firstYes;
    changePercent = firstYes > 0 ? ((change / firstYes) * 100) : 0;
  }

  const getVolatility = () => {
    if (data.length < 10) return { level: "Low", color: "text-green-500" };

    let totalChange = 0;
    for (let i = 1; i < data.length; i++) {
      if (isMultiOutcome) {
        const prevProbs = data[i-1].outcomeProbabilities || [];
        const currProbs = data[i].outcomeProbabilities || [];
        if (prevProbs.length > 0 && currProbs.length > 0) {
          // Calculate average change across all outcomes
          const avgChange = prevProbs.reduce((sum, prob, idx) => 
            sum + Math.abs(prob - (currProbs[idx] || prob)), 0) / prevProbs.length;
          totalChange += avgChange;
        }
      } else {
        const prevProb = data[i-1].probabilityYes || 0;
        const currProb = data[i].probabilityYes || 0;
        totalChange += Math.abs(currProb - prevProb);
      }
    }
    const avgChange = totalChange / (data.length - 1);

    if (avgChange > 500) return { level: "High", color: "text-red-500" };
    if (avgChange > 200) return { level: "Medium", color: "text-yellow-500" };
    return { level: "Low", color: "text-green-500" };
  };

  const volatility = getVolatility();

  const [tooltip, setTooltip] = useState<{
    visible: boolean;
    x: number;
    y: number;
    yesValue?: number;
    noValue?: number;
    outcomeValues?: { [key: number]: number };
    time: string;
  } | null>(null);

  // ... (existing code)

  useEffect(() => {
    if (!chartContainerRef.current) return;

    // Ensure container has dimensions
    if (chartContainerRef.current.clientWidth === 0) {
      // Wait for next frame if container doesn't have dimensions yet
      const timer = setTimeout(() => {
        if (!chartContainerRef.current || chartContainerRef.current.clientWidth === 0) return;
        initializeChart();
      }, 100);
      return () => clearTimeout(timer);
    }

    initializeChart();

    function initializeChart() {
      if (!chartContainerRef.current) return;

      // Clean up existing chart if any
      if (chartRef.current) {
        chartRef.current.remove();
        chartRef.current = null;
      }

      // Reset series refs
      yesSeriesRef.current = null;
      noSeriesRef.current = null;
      outcomeSeriesRefs.current.clear();
      lastUpdateLengthRef.current = 0;

      // Initialize chart
      const chart = createChart(chartContainerRef.current, {
        layout: {
          background: { type: ColorType.Solid, color: "transparent" },
          textColor: "#9ca3af", // text-muted-foreground
        },
        grid: {
          vertLines: { color: "rgba(255, 255, 255, 0.1)" },
          horzLines: { color: "rgba(255, 255, 255, 0.1)" },
        },
        width: chartContainerRef.current.clientWidth || 800,
        height: 350,
        timeScale: {
          timeVisible: true,
          secondsVisible: false,
          borderColor: "rgba(255, 255, 255, 0.1)",
        },
        rightPriceScale: {
          borderColor: "rgba(255, 255, 255, 0.1)",
          scaleMargins: {
            top: 0.1,
            bottom: 0.1,
          },
        },
        crosshair: {
          vertLine: {
            width: 1,
            color: "rgba(255, 255, 255, 0.4)",
            style: 0,
          },
          horzLine: {
            visible: false,
            labelVisible: false,
          },
        },
      });

      chartRef.current = chart;

      // Initialize series after chart is created
      initializeSeries(chart);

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
          const isMultiOutcomeMarket = (outcomeCount && outcomeCount > 2);
          const numOutcomes = outcomeCount || 2;

          if (isMultiOutcomeMarket && numOutcomes > 2) {
            // Multi-outcome: get values for all outcomes
            const outcomeValues: { [key: number]: number } = {};
            for (let i = 0; i < numOutcomes; i++) {
              const series = outcomeSeriesRefs.current.get(i);
              if (series) {
                const seriesData = param.seriesData.get(series);
                outcomeValues[i] = seriesData && "value" in seriesData ? (seriesData.value as number) : 0;
              }
            }

            const date = new Date((param.time as number) * 1000);
            const timeStr = date.toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            });

            const tooltipWidth = 200;
            const tooltipHeight = 60 + (numOutcomes * 30);
            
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
            
            y = Math.max(0, Math.min(y, chartContainerRef.current!.clientHeight - tooltipHeight));

            setTooltip({
              visible: true,
              x,
              y,
              outcomeValues,
              time: timeStr,
            });
          } else {
            // Binary market
            const yesData = param.seriesData.get(yesSeriesRef.current!);
            const noData = param.seriesData.get(noSeriesRef.current!);
            
            const yesValue = yesData && "value" in yesData ? (yesData.value as number) : 0;
            const noValue = noData && "value" in noData ? (noData.value as number) : 0;

            const date = new Date((param.time as number) * 1000);
            const timeStr = date.toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            });

            const tooltipWidth = 200;
            const tooltipHeight = 120;
            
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
        }
      });

      // Handle resize
      const handleResize = () => {
        if (chartContainerRef.current && chartRef.current) {
          chartRef.current.applyOptions({ width: chartContainerRef.current.clientWidth });
        }
      };

      window.addEventListener("resize", handleResize);

      return () => {
        window.removeEventListener("resize", handleResize);
        if (chartRef.current) {
          chartRef.current.remove();
        }
      };
    }

    function initializeSeries(chart: IChartApi) {
      // Determine if multi-outcome based on props (data may not be loaded yet)
      const isMultiOutcomeMarket = outcomeCount && outcomeCount > 2;
      const numOutcomes = outcomeCount || 2;

      if (isMultiOutcomeMarket && numOutcomes > 2) {
        // Multi-outcome market: create series for each outcome
        const colors = [
          { line: '#10b981', top: 'rgba(16, 185, 129, 0.4)', bottom: 'rgba(16, 185, 129, 0.0)' }, // Green
          { line: '#ef4444', top: 'rgba(239, 68, 68, 0.4)', bottom: 'rgba(239, 68, 68, 0.0)' }, // Red
          { line: '#3b82f6', top: 'rgba(59, 130, 246, 0.4)', bottom: 'rgba(59, 130, 246, 0.0)' }, // Blue
          { line: '#f59e0b', top: 'rgba(245, 158, 11, 0.4)', bottom: 'rgba(245, 158, 11, 0.0)' }, // Amber
          { line: '#8b5cf6', top: 'rgba(139, 92, 246, 0.4)', bottom: 'rgba(139, 92, 246, 0.0)' }, // Purple
          { line: '#ec4899', top: 'rgba(236, 72, 153, 0.4)', bottom: 'rgba(236, 72, 153, 0.0)' }, // Pink
          { line: '#06b6d4', top: 'rgba(6, 182, 212, 0.4)', bottom: 'rgba(6, 182, 212, 0.0)' }, // Cyan
          { line: '#84cc16', top: 'rgba(132, 204, 22, 0.4)', bottom: 'rgba(132, 204, 22, 0.0)' }, // Lime
          { line: '#f97316', top: 'rgba(249, 115, 22, 0.4)', bottom: 'rgba(249, 115, 22, 0.0)' }, // Orange
          { line: '#6366f1', top: 'rgba(99, 102, 241, 0.4)', bottom: 'rgba(99, 102, 241, 0.0)' }, // Indigo
        ];

        for (let i = 0; i < numOutcomes; i++) {
          const color = colors[i % colors.length];
          const series = chart.addSeries(AreaSeries, {
            lineColor: color.line,
            topColor: color.top,
            bottomColor: color.bottom,
            lineWidth: 2,
            priceFormat: {
              type: "price",
              precision: 2,
              minMove: 0.01,
            },
          }) as ISeriesApi<"Area">;
          outcomeSeriesRefs.current.set(i, series);
        }
      } else {
        // Binary market: YES and NO series
        const yesSeries = chart.addSeries(AreaSeries, {
          lineColor: "#10b981",
          topColor: "rgba(16, 185, 129, 0.4)",
          bottomColor: "rgba(16, 185, 129, 0.0)",
          lineWidth: 2,
          priceFormat: {
            type: "price",
            precision: 2,
            minMove: 0.01,
          },
        }) as ISeriesApi<"Area">;
        yesSeriesRef.current = yesSeries;

        const noSeries = chart.addSeries(AreaSeries, {
          lineColor: "#ef4444",
          topColor: "rgba(239, 68, 68, 0.4)",
          bottomColor: "rgba(239, 68, 68, 0.0)",
          lineWidth: 2,
          priceFormat: {
            type: "price",
            precision: 2,
            minMove: 0.01,
          },
        }) as ISeriesApi<"Area">;
        noSeriesRef.current = noSeries;
      }
    }
  }, [outcomeCount, outcomes]);

  // Update data
  useEffect(() => {
    if (data.length === 0) return;
    if (!chartRef.current) return; // Wait for chart to be initialized

    const isMultiOutcomeMarket = (outcomeCount && outcomeCount > 2) || 
      (data.length > 0 && data[0].outcomeProbabilities && data[0].outcomeProbabilities.length > 2);
    const numOutcomes = outcomeCount || (data.length > 0 && data[0].outcomeCount) || 
      (data.length > 0 && data[0].outcomeProbabilities?.length) || 2;

    if (isMultiOutcomeMarket && numOutcomes > 2) {
      // Multi-outcome market: update all outcome series
      const sortedData = [...data].sort((a, b) => a.timestamp - b.timestamp);
      
      for (let i = 0; i < numOutcomes; i++) {
        const series = outcomeSeriesRefs.current.get(i);
        if (series) {
          const outcomeData = sortedData
            .map((d) => {
              const probs = d.outcomeProbabilities || [];
              if (probs.length <= i || probs[i] === undefined || probs[i] === null || isNaN(probs[i])) {
                return null;
              }
              const value = probs[i] / 100;
              if (isNaN(value) || !isFinite(value)) {
                return null;
              }
              return {
                time: Math.floor(d.timestamp / 1000) as Time,
                value: value,
              };
            })
            .filter((v): v is { time: Time; value: number } => v !== null)
            .filter((v, idx, arr) => idx === 0 || v.time !== arr[idx - 1].time);
          
          if (outcomeData.length > 0) {
            console.log(`[ProbabilityGraph] Setting ${outcomeData.length} data points for outcome ${i}`);
            series.setData(outcomeData);
          }
        } else {
          console.warn(`[ProbabilityGraph] Series ${i} not found for multi-outcome market`);
        }
      }
      
      lastUpdateLengthRef.current = data.length;
    } else {
      // Binary market
      if (!yesSeriesRef.current || !noSeriesRef.current) {
        console.warn('[ProbabilityGraph] Series not initialized yet, waiting...');
        return;
      }

      const isInitialLoad = lastUpdateLengthRef.current === 0;
      const newPointsCount = data.length - lastUpdateLengthRef.current;

    if (isInitialLoad || newPointsCount >= data.length * 0.5) {
      // For initial load or large changes (50%+ new data), do a full refresh
      // Sort data by timestamp ascending
      const sortedData = [...data].sort((a, b) => a.timestamp - b.timestamp);

      const yesData = sortedData
        .map((d) => {
          const probYes = d.probabilityYes;
          if (probYes === undefined || probYes === null || isNaN(probYes)) {
            return null;
          }
          const value = probYes / 100;
          if (isNaN(value) || !isFinite(value)) {
            return null;
          }
          return {
            time: Math.floor(d.timestamp / 1000) as Time,
            value: value,
          };
        })
        .filter((v): v is { time: Time; value: number } => v !== null);

      const noData = sortedData
        .map((d) => {
          const probYes = d.probabilityYes;
          if (probYes === undefined || probYes === null || isNaN(probYes)) {
            return null;
          }
          const value = (10000 - probYes) / 100;
          if (isNaN(value) || !isFinite(value)) {
            return null;
          }
          return {
            time: Math.floor(d.timestamp / 1000) as Time,
            value: value,
          };
        })
        .filter((v): v is { time: Time; value: number } => v !== null);

      // Deduplicate by time
      const uniqueYesData = yesData.filter(
        (v, i, a) => i === 0 || v.time !== a[i - 1].time
      );
      const uniqueNoData = noData.filter(
        (v, i, a) => i === 0 || v.time !== a[i - 1].time
      );

      // Full data replacement
      if (uniqueYesData.length > 0) {
        console.log(`[ProbabilityGraph] Setting ${uniqueYesData.length} YES data points`);
        yesSeriesRef.current.setData(uniqueYesData);
      }
      if (uniqueNoData.length > 0) {
        console.log(`[ProbabilityGraph] Setting ${uniqueNoData.length} NO data points`);
        noSeriesRef.current.setData(uniqueNoData);
      }
    } else if (newPointsCount > 0) {
      // For small updates, add only new data points incrementally
      const newData = data.slice(lastUpdateLengthRef.current);

      const newYesPoints = newData
        .map((d) => {
          const probYes = d.probabilityYes;
          if (probYes === undefined || probYes === null || isNaN(probYes)) {
            return null;
          }
          const value = probYes / 100;
          if (isNaN(value) || !isFinite(value)) {
            return null;
          }
          return {
            time: Math.floor(d.timestamp / 1000) as Time,
            value: value,
          };
        })
        .filter((v): v is { time: Time; value: number } => v !== null);

      const newNoPoints = newData
        .map((d) => {
          const probYes = d.probabilityYes;
          if (probYes === undefined || probYes === null || isNaN(probYes)) {
            return null;
          }
          const value = (10000 - probYes) / 100;
          if (isNaN(value) || !isFinite(value)) {
            return null;
          }
          return {
            time: Math.floor(d.timestamp / 1000) as Time,
            value: value,
          };
        })
        .filter((v): v is { time: Time; value: number } => v !== null);

      // Add new points only
      if (newYesPoints.length > 0) {
        yesSeriesRef.current.update(newYesPoints[0]);
      }
      if (newNoPoints.length > 0) {
        noSeriesRef.current.update(newNoPoints[0]);
      }
      }
      
      lastUpdateLengthRef.current = data.length;
    }

    if (chartRef.current) {
      chartRef.current.timeScale().fitContent();
    }
  }, [data, outcomeCount]);

  return (
    <Card className="glassmorphic border-primary/20 shadow-lg">
      <CardHeader>
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div className="flex items-center gap-2">
            <Activity className="h-5 w-5 text-primary" />
            <CardTitle className="text-lg md:text-xl">
              Probability History
            </CardTitle>
          </div>
          {data.length > 0 && (
            <div className="flex items-center gap-3 flex-wrap">
              {change !== 0 && (
                <Badge
                  variant={change > 0 ? "default" : "destructive"}
                  className="gap-1.5 px-3 py-1"
                >
                  {change > 0 ? (
                    <TrendingUp className="h-3.5 w-3.5" />
                  ) : (
                    <TrendingDown className="h-3.5 w-3.5" />
                  )}
                  <span className="font-data">
                    {change > 0 ? "+" : ""}
                    {changePercent.toFixed(2)}%
                  </span>
                </Badge>
              )}
              <Badge variant="outline" className={`gap-1.5 ${volatility.color}`}>
                <Activity className="h-3 w-3" />
                {volatility.level} Volatility
              </Badge>
            </div>
          )}
        </div>
      </CardHeader>
      <CardContent>
        {loading && data.length === 0 ? (
          <div className="flex items-center justify-center py-12">
            <Spinner size="lg" />
          </div>
        ) : error && data.length === 0 ? (
          <div className="text-center py-8 text-destructive">
            <p>Failed to load probability history</p>
            <p className="text-sm mt-2">{error}</p>
          </div>
        ) : data.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            No trading history yet. Be the first to trade!
          </div>
        ) : (
          <>
            <div className="relative">
              <div ref={chartContainerRef} className="w-full h-[350px]" />
              {tooltip && tooltip.visible && (
                <div
                  className="absolute z-10 glassmorphic p-3 border border-border/50 shadow-2xl rounded-lg backdrop-blur-md pointer-events-none"
                  style={{
                    left: tooltip.x,
                    top: tooltip.y,
                    minWidth: "180px",
                  }}
                >
                  <p className="text-sm font-semibold mb-2 text-primary">
                    {tooltip.time}
                  </p>
                  <div className="space-y-1.5">
                    {tooltip.outcomeValues !== undefined ? (
                      // Multi-outcome tooltip
                      Object.entries(tooltip.outcomeValues).map(([idx, value]) => {
                        const outcomeIndex = parseInt(idx);
                        const outcomeName = outcomes && outcomes[outcomeIndex] ? outcomes[outcomeIndex] : `Outcome ${outcomeIndex + 1}`;
                        const colors = ['bg-green-500', 'bg-red-500', 'bg-blue-500', 'bg-amber-500', 'bg-purple-500', 'bg-pink-500', 'bg-cyan-500', 'bg-lime-500', 'bg-orange-500', 'bg-indigo-500'];
                        const textColors = ['text-green-500', 'text-red-500', 'text-blue-500', 'text-amber-500', 'text-purple-500', 'text-pink-500', 'text-cyan-500', 'text-lime-500', 'text-orange-500', 'text-indigo-500'];
                        const colorClass = colors[outcomeIndex % colors.length];
                        const textColorClass = textColors[outcomeIndex % textColors.length];
                        return (
                          <div key={idx} className="flex items-center justify-between gap-4">
                            <div className="flex items-center gap-2">
                              <div className={`w-2 h-2 rounded-full ${colorClass}`} />
                              <span className="text-xs text-muted-foreground">{outcomeName}</span>
                            </div>
                            <span className={`text-sm font-bold font-data ${textColorClass}`}>
                              {value.toFixed(2)}%
                            </span>
                          </div>
                        );
                      })
                    ) : (
                      // Binary market tooltip
                      <>
                        <div className="flex items-center justify-between gap-4">
                          <div className="flex items-center gap-2">
                            <div className="w-2 h-2 rounded-full bg-green-500" />
                            <span className="text-xs text-muted-foreground">YES</span>
                          </div>
                          <span className="text-sm font-bold text-green-500 font-data">
                            {tooltip.yesValue?.toFixed(2) || "0.00"}%
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-4">
                          <div className="flex items-center gap-2">
                            <div className="w-2 h-2 rounded-full bg-red-500" />
                            <span className="text-xs text-muted-foreground">NO</span>
                          </div>
                          <span className="text-sm font-bold text-red-500 font-data">
                            {tooltip.noValue?.toFixed(2) || "0.00"}%
                          </span>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>
            <div className="mt-4 flex items-center justify-between text-xs text-muted-foreground">
              <span>{data.length} data points</span>
              <span>Updates every 10 seconds</span>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
