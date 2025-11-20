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
        <h2 className="brutalist-title text-3xl mb-6 pb-4 border-b-8 border-foreground">
          PREDICTION MARKETS
        </h2>
        <Card>
          <CardContent className="text-center py-12">
            <div className="flex flex-col items-center gap-4">
              <Spinner size="lg" />
              <p className="brutalist-mono text-xs uppercase font-bold">
                LOADING MARKETS FROM BLOCKCHAIN...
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
        <h2 className="brutalist-title text-3xl mb-6 pb-4 border-b-8 border-foreground">
          PREDICTION MARKETS
        </h2>
        <Card className="border-foreground">
          <CardContent className="text-center py-12">
            <p className="brutalist-mono text-sm uppercase mb-4">{error}</p>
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
      <h2 className="brutalist-title text-3xl mb-6 pb-4 border-b-8 border-foreground">
        PREDICTION MARKETS
      </h2>
      <div className="flex flex-col md:flex-row justify-center items-center mb-6 gap-4 pb-6 border-b-8 border-foreground">
        {leftAction && <div>{leftAction}</div>}
        <Button
          onClick={async () => {
            setIsRefreshing(true);
            await refetch();
            setIsRefreshing(false);
          }}
          variant="outline"
          size="sm"
          disabled={isRefreshing || loading}
        >
          {isRefreshing || loading ? (
            <span className="flex items-center gap-2">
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
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="all">ALL ({markets.length})</TabsTrigger>
            <TabsTrigger value="active">
              ACTIVE (
              {
                markets.filter((m) => !m.isResolved && Date.now() < m.closeTime)
                  .length
              }
              )
            </TabsTrigger>
            <TabsTrigger value="resolved">
              RESOLVED ({markets.filter((m) => m.isResolved).length})
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3 auto-rows-fr">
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
            return (
              <MultiOutcomeMarketCard
                key={market.id}
                market={{
                  marketId: market.id,
                  statement: market.statement,
                  creator: market.creator,
                  outcomes: (market as any).outcomes || [],
                  outcomeCount:
                    (market as any).outcomeCount ||
                    (market as any).outcomes?.length ||
                    0,
                  closeTime: market.closeTime,
                  isResolved: market.isResolved,
                  winningOutcomeIndex: (market as any).winningOutcomeIndex,
                  marketType: "multi-outcome",
                }}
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
        <Card>
          <CardContent className="text-center py-12">
            <p className="brutalist-mono text-sm uppercase font-bold mb-4">
              NO MARKETS MATCH YOUR FILTERS.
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
        <Card>
          <CardContent className="text-center py-12">
            <p className="text-muted-foreground mb-2">
              No markets yet. Create the first one!
            </p>
            <p className="brutalist-mono text-xs uppercase opacity-60">
              MARKETS WILL APPEAR HERE AFTER DEPLOYMENT AND CREATION.
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
