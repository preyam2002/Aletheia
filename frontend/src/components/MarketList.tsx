"use client";

import { useState, useMemo } from "react";
import { MarketCard } from "./MarketCard";
import { YieldingMarketCard } from "./YieldingMarketCard";
import { useMarkets } from "@/hooks/useMarkets";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { LoadingCard } from "@/components/ui/loading-state";
import { ErrorState } from "@/components/ui/error-state";
import { EmptyState, EmptyListState } from "./EmptyState";
import { RefreshButton } from "./RefreshButton";
import { SearchInput } from "./SearchInput";
import { FilterTabs } from "./FilterTabs";
import { CardGrid } from "./CardGrid";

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
      <LoadingCard message="Loading markets from blockchain..." />
    );
  }

  if (error) {
    return (
      <ErrorState
        message={error}
        onRetry={refetch}
        retryLabel="RETRY"
      />
    );
  }

  return (
    <div>
      <div className="flex flex-col sm:flex-row justify-center items-stretch sm:items-center mb-6 gap-4 pb-6 border-b-2 border-foreground/90">
        {leftAction && <div className="w-full sm:w-auto">{leftAction}</div>}
        <RefreshButton
          onRefresh={async () => {
            setIsRefreshing(true);
            await refetch();
            setIsRefreshing(false);
          }}
          loading={isRefreshing || loading}
          className="w-full sm:w-auto"
        />
      </div>

      {/* Filters */}
      <div className="mb-6 space-y-4">
        {/* Search */}
        <SearchInput
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="SEARCH MARKETS..."
          className="w-full"
        />

        {/* Filter buttons */}
        <FilterTabs
          value={filter}
          onValueChange={(value) => setFilter(value as FilterType)}
          options={[
            {
              value: "all",
              label: "ALL",
              shortLabel: "ALL",
              count: markets.length,
            },
            {
              value: "active",
              label: "ACTIVE",
              shortLabel: "ACT",
              count: markets.filter(
                (m) => !m.isResolved && Date.now() < m.closeTime
              ).length,
            },
            {
              value: "resolved",
              label: "RESOLVED",
              shortLabel: "RES",
              count: markets.filter((m) => m.isResolved).length,
            },
          ]}
        />
      </div>

      <CardGrid columns={{ default: 1, sm: 2, lg: 3 }} gap={6}>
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
          } else {
            // Unified market card for both binary and multi-outcome markets
            return (
              <MarketCard
                key={market.id}
                market={market}
              />
            );
          }
        })}
      </CardGrid>

      {filteredMarkets.length === 0 && markets.length > 0 && (
        <EmptyState
          title="No markets match your filters."
          actionLabel="CLEAR FILTERS"
          onAction={() => {
            setSearchQuery("");
            setFilter("all");
          }}
        />
      )}

      {markets.length === 0 && (
        <EmptyState
          title="No markets yet. Create the first one!"
          message="Markets will appear here after deployment and creation."
        />
      )}
    </div>
  );
}
