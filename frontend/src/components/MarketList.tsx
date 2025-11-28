"use client";

import { useState, useMemo } from "react";
import { BinaryMarketCard } from "./BinaryMarketCard";
import { YieldingMarketCard } from "./YieldingMarketCard";
import { MultiOutcomeMarketCard } from "./MultiOutcomeMarketCard";
import { useMarkets } from "@/hooks/useMarkets";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Spinner } from "@/components/ui/spinner";

type FilterType = "all" | "active" | "resolved";

interface MarketListProps {
  leftAction?: React.ReactNode;
}

export function MarketList({ leftAction }: MarketListProps) {
  const { markets, loading, error, refetch } = useMarkets();
  const [searchQuery, setSearchQuery] = useState("");
  const [filter, setFilter] = useState<FilterType>("all");
  const [isRefreshing, setIsRefreshing] = useState(false);

  const filteredMarkets = useMemo(() => {
    let filtered = markets;

    // Apply status filter
    if (filter === "active") {
      filtered = filtered.filter(
        (m) => !m.isResolved && Date.now() < m.closeTime
      );
    } else if (filter === "resolved") {
      filtered = filtered.filter((m) => m.isResolved);
    }

    // Apply search query
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter((m) =>
        m.statement.toLowerCase().includes(query)
      );
    }

    return [...filtered].sort(
      (a, b) => (b.createdAt || 0) - (a.createdAt || 0)
    );
  }, [markets, filter, searchQuery]);

  if (loading) {
    return (
      <div>
        <Card className="glassmorphic">
          <CardContent className="text-center py-12">
            <div className="flex flex-col items-center gap-4">
              <Spinner size="lg" />
              <p className="text-xs font-bold text-foreground/90">
                Loading markets from blockchain...
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (error) {
    return (
      <div>
        <Card className="glassmorphic border-foreground">
          <CardContent className="text-center py-12">
            <p className="text-sm font-semibold mb-4 text-foreground/90">
              {error}
            </p>
            <Button onClick={refetch} variant="outline">
              RETRY
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div>
      <div className="flex flex-col sm:flex-row justify-center items-stretch sm:items-center mb-6 gap-4 pb-6 border-b-2 border-foreground/90">
        {leftAction && <div className="w-full sm:w-auto">{leftAction}</div>}
        <Button
          onClick={async () => {
            setIsRefreshing(true);
            await refetch();
            setIsRefreshing(false);
          }}
          variant="outline"
          size="sm"
          disabled={isRefreshing || loading}
          className="w-full sm:w-auto"
        >
          {isRefreshing || loading ? (
            <span className="flex items-center gap-2 justify-center">
              <Spinner size="sm" />
              REFRESHING...
            </span>
          ) : (
            "REFRESH"
          )}
        </Button>
      </div>

      {/* Filters */}
      <div className="mb-6 space-y-4">
        {/* Search */}
        <div>
          <Input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="SEARCH MARKETS..."
            className="w-full"
          />
        </div>

        {/* Filter buttons */}
        <Tabs
          value={filter}
          onValueChange={(value) => setFilter(value as FilterType)}
        >
          <TabsList className="grid w-full grid-cols-3 gap-1">
            <TabsTrigger value="all" className="text-xs sm:text-sm">
              <span className="hidden sm:inline">ALL ({markets.length})</span>
              <span className="sm:hidden">ALL ({markets.length})</span>
            </TabsTrigger>
            <TabsTrigger value="active" className="text-xs sm:text-sm">
              <span className="hidden sm:inline">
                ACTIVE (
                {
                  markets.filter(
                    (m) => !m.isResolved && Date.now() < m.closeTime
                  ).length
                }
                )
              </span>
              <span className="sm:hidden">
                ACT (
                {
                  markets.filter(
                    (m) => !m.isResolved && Date.now() < m.closeTime
                  ).length
                }
                )
              </span>
            </TabsTrigger>
            <TabsTrigger value="resolved" className="text-xs sm:text-sm">
              <span className="hidden sm:inline">
                RESOLVED ({markets.filter((m) => m.isResolved).length})
              </span>
              <span className="sm:hidden">
                RES ({markets.filter((m) => m.isResolved).length})
              </span>
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      <div className="grid gap-6 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 auto-rows-fr">
        {filteredMarkets.map((market) => {
          // Render appropriate card based on market type
          const marketType = (market as any).marketType || "binary";

          if (marketType === "yielding") {
            // Yielding market card with APR display
            return (
              <YieldingMarketCard
                key={market.id}
                market={{
                  marketId: market.id,
                  statement: market.statement,
                  closeTime: market.closeTime,
                  isResolved: market.isResolved,
                  outcome: market.outcome,
                  probabilityYes: market.probabilityYes || 5000,
                  duration: (market as any).duration || 30,
                  estimatedYield: (market as any).estimatedYield || 5,
                }}
              />
            );
          } else if (marketType === "multi-outcome") {
            // Multi-outcome market card
            const outcomeCount =
              (market as any).outcomeCount ||
              (market as any).outcomes?.length ||
              0;
            // Try to use actual probabilities from market data, fall back to equal distribution
            let probabilities: number[] = [];

            if (
              (market as any).outcomeProbabilities &&
              Array.isArray((market as any).outcomeProbabilities)
            ) {
              // Use actual probabilities from backend
              probabilities = (market as any).outcomeProbabilities;
            } else {
              // Fallback: equal probability distribution
              const equalProb =
                outcomeCount > 0 ? Math.round(10000 / outcomeCount) : 0;
              probabilities = Array(outcomeCount).fill(equalProb);
            }

            return (
              <MultiOutcomeMarketCard
                key={market.id}
                market={{
                  marketId: market.id,
                  statement: market.statement,
                  creator: market.creator,
                  outcomes: (market as any).outcomes || [],
                  outcomeCount,
                  closeTime: market.closeTime,
                  resolveTime: market.resolveTime,
                  isResolved: market.isResolved,
                  winningOutcomeIndex: (market as any).winningOutcomeIndex,
                  marketType: "multi-outcome",
                  category: (market as any).category,
                }}
                probabilities={probabilities}
                onRefresh={refetch}
              />
            );
          } else {
            // Default binary market card
            return (
              <BinaryMarketCard
                key={market.id}
                market={market}
                onRefresh={refetch}
              />
            );
          }
        })}
      </div>

      {filteredMarkets.length === 0 && markets.length > 0 && (
        <Card className="glassmorphic">
          <CardContent className="text-center py-12">
            <p className="text-sm font-bold mb-4 text-foreground/90">
              No markets match your filters.
            </p>
            <Button
              onClick={() => {
                setSearchQuery("");
                setFilter("all");
              }}
              variant="link"
              size="sm"
            >
              CLEAR FILTERS
            </Button>
          </CardContent>
        </Card>
      )}

      {markets.length === 0 && (
        <Card className="glassmorphic">
          <CardContent className="text-center py-12">
            <p className="text-muted-foreground mb-2">
              No markets yet. Create the first one!
            </p>
            <p className="text-xs font-semibold text-muted-foreground/90">
              Markets will appear here after deployment and creation.
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
